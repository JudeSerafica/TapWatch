import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

// ~3 MB of base64; stays under Vercel's 4.5 MB request body limit
const MAX_IMAGE_DATA_URL_LENGTH = 4_000_000

// Tried in order: when one is busy, slow or fails, the next one takes over.
// UnoRouter's free Gemini allows only 1 request per minute per account, so
// OpenAI (paid, high limits) answers most of the rest, and Groq's
// vision-capable Qwen is the free last resort. A provider whose key is not
// set is skipped. (UnoRouter's gpt-4o:free was tried and dropped: its
// provider strips the image and takes over 90 s to answer.)
const PROVIDERS = [
  {
    name: 'UnoRouter Gemini',
    url: 'https://api.unorouter.com/v1/chat/completions',
    keyEnv: 'UNOROUTER_API_KEY',
    model: 'gemini-2.5-flash:free',
  },
  {
    // Gemini straight from Google AI Studio (separate limits from UnoRouter).
    // gemini-2.5-flash is closed to new AI Studio accounts; 3.5-flash-lite got
    // every test photo right, while 3.5-flash and flash-latest were overloaded.
    name: 'Google Gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    keyEnv: 'GEMINI_API_KEY',
    model: 'gemini-3.5-flash-lite',
  },
  {
    // Paid OpenAI account: needs credits, otherwise it answers 429 and is skipped
    name: 'OpenAI GPT-4o mini',
    url: 'https://api.openai.com/v1/chat/completions',
    keyEnv: 'OPENAI_API_KEY',
    model: 'gpt-4o-mini',
  },
  {
    name: 'Groq Qwen',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    keyEnv: 'GROQ_API_KEY',
    model: 'qwen/qwen3.8-27b',
  },
]
// A provider that has not answered by then is treated as busy, so one slow
// provider never keeps the resident waiting.
const PROVIDER_TIMEOUT_MS = 12_000
const VALID_TYPES = ['Fire', 'Flood', 'Crime', 'Accident', 'Disturbance', 'Unknown']

const SYSTEM_PROMPT =
  'You verify photos for a barangay emergency reporting app in the Philippines. ' +
  'Respond with ONLY valid JSON, no markdown, no thinking tags.'

const JSON_SHAPE =
  '{"type":"Accident","confidence":0.9,"urgency":"high","detected":["motorcycle","tricycle","vehicles in contact"],' +
  '"hasVictims":false,"environmentalHazards":[],"recommendedAction":"Send barangay responders",' +
  '"reasoning":"one or two sentences about what the photo shows","isIncidentRelated":true,"nonIncidentReason":"",' +
  '"isAuthentic":true,"authenticityConfidence":0.9,"manipulationDetected":false,"fakeness_indicators":[],' +
  '"authenticity_reasoning":"Real photo","image_source":"real_photo"}'

// The resident's description is deliberately NOT sent: the photo is judged on
// its own, and the client compares the photo's type with the description's
// type to catch mismatches. (Sending it also made the model return "{}" on
// some unrelated photos.)
const USER_PROMPT = [
  'A resident submitted this photo as evidence of an incident.',
  '',
  'Look carefully at the whole photo before deciding: how vehicles are positioned, whether they touch each other, ' +
    'any damage, what people are doing, water levels, smoke or flames.',
  '',
  'Rules:',
  '1. Real incident photos are often subtle. Accident includes minor collisions: two vehicles touching, pressed or ' +
    'wedged against each other, a vehicle stopped at an odd angle in the road, a fallen motorcycle, broken parts on ' +
    'the road, or people inspecting damaged vehicles. Common vehicles here are tricycles, jeepneys, motorcycles, ' +
    'e-bikes and pedicabs.',
  '2. Fire = flames, smoke, burning or burnt structures. Flood = flooded streets or houses, rising water. ' +
    'Crime = theft, robbery, vandalism, violence, weapons, break-ins. Disturbance = fights, crowds in conflict, ' +
    'riots, loud gatherings causing trouble.',
  '3. Use type "Unknown" with isIncidentRelated false ONLY when the photo is clearly unrelated: a selfie, food, ' +
    'a party, a pet, a screenshot, a drawing or graphic, or an ordinary scene with no sign of any incident.',
  '',
  `Respond with ONLY valid JSON (no markdown) in exactly this shape:\n${JSON_SHAPE}`,
].join('\n')

/** Parse the model's reply; returns the object only if it has the fields the app relies on. */
function parseAnalysis(content) {
  try {
    const stripped = content
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/g, '')
      .trim()
    const match = stripped.match(/\{[\s\S]*\}/)
    if (!match) return null
    const obj = JSON.parse(match[0])
    if (!VALID_TYPES.includes(obj.type) || typeof obj.isIncidentRelated !== 'boolean') return null
    return obj
  } catch {
    return null
  }
}

async function analyzeOnce(provider, apiKey, imageDataUrl) {
  const response = await fetch(provider.url, {
    method: 'POST',
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
            { type: 'text', text: USER_PROMPT },
          ],
        },
      ],
      temperature: 0.2,
      max_tokens: 800,
    }),
  })

  if (!response.ok) {
    const err = await response.text()
    console.error(`[AI/analyze-image] ${provider.name} error:`, response.status, err.substring(0, 200))
    return { status: response.status }
  }

  const data = await response.json()
  return { analysis: parseAnalysis(data.choices?.[0]?.message?.content || '') }
}

async function handler(req, res) {
  if (handleCors(req, res)) return

  const supabase = getServiceClient()
  if (!supabase) return res.status(500).json({ error: 'Server configuration error.' })

  // Only signed-in users may use the AI proxy (prevents anonymous key abuse)
  if (!(await requireUser(req, res, supabase))) return

  const { imageDataUrl } = req.body || {}
  if (typeof imageDataUrl !== 'string' || !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(imageDataUrl))
    return res.status(400).json({ error: 'imageDataUrl must be a base64 image data URL' })
  if (imageDataUrl.length > MAX_IMAGE_DATA_URL_LENGTH)
    return res.status(413).json({ error: 'Image is too large.' })

  const providers = PROVIDERS.filter((p) => process.env[p.keyEnv])
  if (providers.length === 0) return res.status(500).json({ error: 'AI service not configured.' })

  let allBusy = true
  for (const provider of providers) {
    // The model occasionally returns an empty or incomplete object; try once more.
    for (let attempt = 0; attempt < 2; attempt++) {
      let result
      try {
        result = await analyzeOnce(provider, process.env[provider.keyEnv], imageDataUrl)
      } catch (err) {
        const timedOut = err.name === 'TimeoutError'
        console.error(`[AI/analyze-image] ${provider.name} ${timedOut ? 'timed out' : 'error:'}`, timedOut ? '' : err.message)
        // A timeout means the provider is overloaded: count it as busy.
        result = { status: timedOut ? 429 : 500 }
      }
      if (result.analysis) {
        return res.status(200).json({ content: JSON.stringify({ ...result.analysis, provider: provider.name }) })
      }
      if (result.status) {
        // 401/403 = key or consent problem with this provider: skip it without
        // changing whether the others were merely busy.
        if (![429, 401, 403].includes(result.status)) allBusy = false
        break // this provider is busy or failing: move on to the next one
      }
      allBusy = false
      console.warn(`[AI/analyze-image] ${provider.name} incomplete reply, attempt`, attempt + 1)
    }
  }

  return allBusy
    ? res.status(429).json({ error: 'AI is busy. Please try again in a moment.' })
    : res.status(502).json({ error: 'AI could not analyze this image. Please try again.' })
}

export default withEnvelope(handler)
