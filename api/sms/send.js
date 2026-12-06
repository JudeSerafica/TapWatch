/**
 * POST /api/sms/send  (body arrives encrypted — see api/_lib/envelope.js)
 *
 * Server-side proxy for the Semaphore SMS API so the API key never ships in
 * the browser/APK bundle. The key is read from SEMAPHORE_API_KEY (no VITE_
 * prefix — Vite only exposes VITE_* variables to client code).
 *
 * Caller must be signed in as admin or responder (not suspended).
 *
 * Body:
 *   { numbers: string[] | string, message: string }   → send
 *   { action: 'balance' }                              → credit balance (admin only)
 *
 * If SEMAPHORE_API_KEY is not set, sends are simulated (200, simulated: true)
 * so local development keeps working.
 */

import { withEnvelope } from '../_lib/envelope.js'
import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'

const SEMAPHORE_BASE = 'https://api.semaphore.co/api/v4'
const MAX_RECIPIENTS = 50
const MAX_MESSAGE_LENGTH = 459 // 3 SMS segments

/** +639171234567 / 639171234567 / 9171234567 / 09171234567 → 09171234567, else null */
function normalizePhPhone(raw) {
  if (typeof raw !== 'string') return null
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('63')) d = '0' + d.slice(2)
  if (!d.startsWith('0')) d = '0' + d
  return /^09\d{9}$/.test(d) ? d : null
}

async function handler(req, res) {
  if (handleCors(req, res)) return

  const supabase = getServiceClient()
  if (!supabase) {
    console.error('[SMS] Missing Supabase credentials.')
    return res.status(500).json({ error: 'Server configuration error.' })
  }

  // ── Caller must be staff ──────────────────────────────────────────────────
  const caller = await requireUser(req, res, supabase)
  if (!caller) return

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_suspended')
    .eq('id', caller.user.id)
    .maybeSingle()

  const role = profile?.role
  if (!profile || profile.is_suspended || (role !== 'admin' && role !== 'responder')) {
    return res.status(403).json({ error: 'Only barangay staff can send SMS.' })
  }

  const apiKey = process.env.SEMAPHORE_API_KEY
  const body = req.body || {}

  // ── Balance check (admin only) ────────────────────────────────────────────
  if (body.action === 'balance') {
    if (role !== 'admin') return res.status(403).json({ error: 'Admin access required.' })
    if (!apiKey) return res.status(200).json({ success: false, error: 'SMS is not configured.' })

    try {
      const r = await fetch(`${SEMAPHORE_BASE}/account?apikey=${encodeURIComponent(apiKey)}`)
      const data = await r.json().catch(() => ({}))
      if (!r.ok) return res.status(502).json({ success: false, error: 'Unable to fetch SMS balance.' })
      return res.status(200).json({ success: true, balance: data.credit_balance, account: data.account_name })
    } catch (err) {
      console.error('[SMS] balance error:', err.message)
      return res.status(502).json({ success: false, error: 'Unable to fetch SMS balance.' })
    }
  }

  // ── Validate send payload ─────────────────────────────────────────────────
  const rawNumbers = Array.isArray(body.numbers) ? body.numbers : [body.numbers]
  const numbers = [...new Set(rawNumbers.map(normalizePhPhone).filter(Boolean))]
  const message = typeof body.message === 'string' ? body.message.trim() : ''

  if (numbers.length === 0)
    return res.status(400).json({ error: 'At least one valid PH mobile number is required.' })
  if (numbers.length > MAX_RECIPIENTS)
    return res.status(400).json({ error: `At most ${MAX_RECIPIENTS} recipients per request.` })
  if (!message || message.length > MAX_MESSAGE_LENGTH)
    return res.status(400).json({ error: `Message must be 1–${MAX_MESSAGE_LENGTH} characters.` })

  if (!apiKey) {
    // Don't log the message or numbers — they can contain personal data.
    console.warn(`[SMS] SEMAPHORE_API_KEY not set — simulated send to ${numbers.length} recipient(s).`)
    return res.status(200).json({ success: true, simulated: true, sent: numbers.length })
  }

  // ── Send (Semaphore accepts comma-separated numbers) ──────────────────────
  try {
    const r = await fetch(`${SEMAPHORE_BASE}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apikey: apiKey,
        number: numbers.join(','),
        message,
        sendername: process.env.SEMAPHORE_SENDER_NAME || 'TapWatch',
      }),
    })
    const data = await r.json().catch(() => ({}))

    if (!r.ok) {
      console.error('[SMS] Semaphore error status', r.status)
      return res.status(502).json({ success: false, error: 'SMS sending failed.' })
    }

    console.log(`[SMS] sent to ${numbers.length} recipient(s) by ${caller.user.id}`)
    return res.status(200).json({ success: true, sent: numbers.length, data })
  } catch (err) {
    console.error('[SMS] send error:', err.message)
    return res.status(502).json({ success: false, error: 'SMS sending failed.' })
  }
}

export default withEnvelope(handler)
