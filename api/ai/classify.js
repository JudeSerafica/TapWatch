import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

const MAX_DESCRIPTION_LENGTH = 2000

async function handler(req, res) {
  if (handleCors(req, res)) return

  const supabase = getServiceClient()
  if (!supabase) return res.status(500).json({ error: 'Server configuration error.' })

  // Only signed-in users may use the AI proxy (prevents anonymous key abuse)
  if (!(await requireUser(req, res, supabase))) return

  const { description } = req.body || {}
  if (typeof description !== 'string' || !description.trim())
    return res.status(400).json({ error: 'description required' })
  if (description.length > MAX_DESCRIPTION_LENGTH)
    return res.status(413).json({ error: 'Description is too long.' })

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
            content:
              'You are an emergency incident classifier for a barangay in the Philippines. Classify into exactly one of: Crime, Fire, Flood, Accident, Disturbance. Respond with ONLY valid JSON, no markdown, no thinking tags.',
          },
          {
            role: 'user',
            content: `Classify this incident: "${description}"\n\nRespond ONLY with this JSON:\n{"type":"Fire","confidence":0.9,"urgency":"critical","keywords":["fire"],"reasoning":"one sentence"}`,
          },
        ],
        temperature: 0.2,
        max_tokens: 300,
      }),
    })

    if (!response.ok) {
      const err = await response.text()
      console.error('[AI/classify] Groq error:', response.status, err.substring(0, 200))
      return res.status(502).json({ error: 'AI service unavailable. Please try again.' })
    }

    const data = await response.json()
    let content = data.choices[0].message.content

    // Strip <think>...</think> blocks that some models emit
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()

    return res.status(200).json({ content })
  } catch (err) {
    console.error('[AI/classify] error:', err.message)
    return res.status(500).json({ error: 'AI service unavailable. Please try again.' })
  }
}

export default withEnvelope(handler)
