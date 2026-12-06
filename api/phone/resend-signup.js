/**
 * POST /api/phone/resend-signup
 *
 * Sign-up flow: resend the SMS OTP for a pending (unconfirmed) phone signup.
 * Uses supabase.auth.resend so the password chosen at signup is untouched.
 *
 * Security:
 *  - 60-second resend cooldown per phone.
 *  - Service-role key never leaves the server.
 */

import { withEnvelope } from '../_lib/envelope.js'
import { createClient } from '@supabase/supabase-js'

const sendCooldown = new Map() // e164 → timestamp

/** Normalise Philippine mobile number to E.164 (+63XXXXXXXXXX) */
function normalizePH(raw) {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('639') && digits.length === 12) return `+${digits}`
  if (digits.startsWith('09')  && digits.length === 11) return `+63${digits.slice(1)}`
  if (digits.startsWith('63')  && digits.length === 12) return `+${digits}`
  return null
}

async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  // ── Env check ─────────────────────────────────────────────────────────────
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const serviceKey  = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Server configuration error. Please contact support.' })
  }

  // ── Input ─────────────────────────────────────────────────────────────────
  const e164 = normalizePH(req.body?.phone || '')
  if (!e164) return res.status(400).json({ error: 'Invalid phone number format.' })

  // ── Rate limit: 60-second cooldown ───────────────────────────────────────
  const now     = Date.now()
  const elapsed = now - (sendCooldown.get(e164) || 0)

  if (elapsed < 60_000) {
    const wait = Math.ceil((60_000 - elapsed) / 1000)
    return res.status(429).json({
      error: `Please wait ${wait} second${wait !== 1 ? 's' : ''} before requesting another code.`,
      waitSeconds: wait,
    })
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { error } = await supabase.auth.resend({ type: 'sms', phone: e164 })

  if (error) {
    console.error('[phone/resend-signup] Supabase error:', error.message)
    const msg = error.message || ''
    if (msg.includes('rate limit') || msg.includes('too many')) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' })
    }
    return res.status(400).json({ error: 'Failed to resend OTP. Please try again.' })
  }

  sendCooldown.set(e164, now)
  return res.status(200).json({ message: 'OTP resent.', phone: e164 })
}

export default withEnvelope(handler)
