import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

// ~3 MB of base64; stays under Vercel's 4.5 MB request body limit
const MAX_IMAGE_DATA_URL_LENGTH = 4_000_000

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

  // Groq serves a vision-capable Qwen model (same key as /api/ai/classify)
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return res.status(500).json({ error: 'AI service not configured.' })

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'qwen/qwen3.8-27b',
        messages: [
          {
            role: 'system',
            content: 'You analyze photos for a barangay emergency app in the Philippines. Respond with ONLY valid JSON, no markdown, no thinking tags.',
          },
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: { url: imageDataUrl, detail: 'low' },
              },
              {
                type: 'text',
                text: `Analyze this image from a Philippine barangay emergency app. Respond with ONLY valid JSON (no markdown):\n{"type":"Fire","confidence":0.95,"urgency":"critical","detected":["flames","smoke"],"hasVictims":false,"environmentalHazards":["fire"],"recommendedAction":"Dispatch fire department","reasoning":"Truck on fire on a road.","isIncidentRelated":true,"nonIncidentReason":"","isAuthentic":true,"authenticityConfidence":0.9,"manipulationDetected":false,"fakeness_indicators":[],"authenticity_reasoning":"Real photo","image_source":"real_photo"}\n\nType rules: Fire=flames/smoke/burning, Flood=water/flooded roads, Crime=robbery/violence, Accident=vehicle crash, Disturbance=fight/riot, Unknown=selfie/food/unrelated`,
              },
            ],
          },
        ],
        temperature: 0.2,
        max_tokens: 600,
      }),
    })

    if (!response.ok) {
      const err = await response.text()
      console.error('[AI/analyze-image] Groq error:', response.status, err.substring(0, 200))
      return res.status(502).json({ error: 'AI service unavailable. Please try again.' })
    }

    const data = await response.json()
    let content = data.choices[0].message.content

    // Strip <think>...</think> blocks if present
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()

    return res.status(200).json({ content })
  } catch (err) {
    console.error('[AI/analyze-image] error:', err.message)
    return res.status(500).json({ error: 'AI service unavailable. Please try again.' })
  }
}

export default withEnvelope(handler)
