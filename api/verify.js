import { withEnvelope } from './_lib/envelope.js'
import bcrypt from 'bcryptjs'
import { timingSafeEqual } from 'crypto'
import { handleCors, getServiceClient } from './_lib/security.js'

// Wrong guesses allowed per issued code before it is burned.
const MAX_ATTEMPTS = 5

function codesMatch(expected, given) {
  const a = Buffer.from(String(expected))
  const b = Buffer.from(String(given))
  return a.length === b.length && timingSafeEqual(a, b)
}

async function handler(req, res) {
  if (handleCors(req, res)) return

  const supabase = getServiceClient()
  if (!supabase) {
    console.error('[VERIFY] Missing Supabase credentials.')
    return res.status(500).json({ error: 'Server configuration error.' })
  }

  const { email, code, password, name } = req.body || {}
  if (typeof email !== 'string' || typeof code !== 'string' || typeof password !== 'string' || !email || !code || !password)
    return res.status(400).json({ error: 'Email, code, and password are required.' })

  const emailLower = email.toLowerCase().trim()

  // ── Look up OTP record ────────────────────────────────────────────────────
  const { data: record, error: fetchError } = await supabase
    .from('otp_codes')
    .select('*')
    .eq('email', emailLower)
    .maybeSingle()

  if (fetchError || !record)
    return res.status(400).json({ error: 'No verification code found. Please create account again.' })

  if (new Date(record.expires_at).getTime() < Date.now()) {
    await supabase.from('otp_codes').delete().eq('email', emailLower)
    return res.status(400).json({ error: 'Verification code expired. Please create account again.' })
  }

  // ── Brute-force guard ─────────────────────────────────────────────────────
  // Count the attempt BEFORE checking the code. The update is conditional on
  // the attempts value we read, so parallel guesses can't share one slot.
  // If the otp_codes.attempts column doesn't exist yet, fall back to atomically
  // deleting (claiming) the code first, so each issued code gets one guess.
  const hasAttemptsColumn = Object.prototype.hasOwnProperty.call(record, 'attempts')
  if (hasAttemptsColumn) {
    const current = record.attempts ?? 0
    if (current >= MAX_ATTEMPTS) {
      await supabase.from('otp_codes').delete().eq('email', emailLower)
      return res.status(429).json({ error: 'Too many incorrect attempts. Please create account again to get a new code.' })
    }
    const { data: claimed, error: claimError } = await supabase
      .from('otp_codes')
      .update({ attempts: current + 1 })
      .eq('email', emailLower)
      .eq('attempts', current)
      .select('email')
    if (claimError || !claimed?.length)
      return res.status(429).json({ error: 'Please wait a moment and try again.' })
  } else {
    const { data: claimed, error: claimError } = await supabase
      .from('otp_codes')
      .delete()
      .eq('email', emailLower)
      .eq('code', record.code)
      .select('email')
    if (claimError || !claimed?.length)
      return res.status(400).json({ error: 'No verification code found. Please create account again.' })
  }

  if (!codesMatch(record.code, code.trim())) {
    return res.status(400).json({
      error: hasAttemptsColumn
        ? 'Incorrect verification code. Please try again.'
        : 'Incorrect verification code. Please create account again to get a new code.',
    })
  }

  // ── Password must match the one submitted at signup ──────────────────────
  const passwordOk = record.password?.startsWith('$2')
    ? await bcrypt.compare(password, record.password)
    : false
  if (!passwordOk) {
    await supabase.from('otp_codes').delete().eq('email', emailLower)
    return res.status(400).json({ error: 'Verification failed. Please create account again.' })
  }

  // ── OTP valid — burn it, then create user in Supabase Auth ───────────────
  await supabase.from('otp_codes').delete().eq('email', emailLower)

  try {
    const { data, error } = await supabase.auth.admin.createUser({
      email: emailLower,
      password: password.trim(),
      user_metadata: {
        full_name: (typeof name === 'string' && name.trim()) || emailLower.split('@')[0],
      },
      email_confirm: true,
    })

    if (error) {
      console.error('[VERIFY ERROR] Supabase user creation failed:', error.message)
      if (error.message?.includes('already been registered') || error.message?.includes('already exists')) {
        return res.status(400).json({ error: 'An account with this email already exists. Please log in instead.' })
      }
      return res.status(400).json({ error: 'Unable to create account. Please try again.' })
    }

    console.log(`[VERIFY] User created: ${emailLower}`)
    return res.status(200).json({
      message: 'Email verified successfully. Account created.',
      user: { id: data.user.id, email: data.user.email },
    })
  } catch (err) {
    console.error('[VERIFY CATCH ERROR]', err.message)
    return res.status(500).json({ error: 'Unable to verify code. Please try again.' })
  }
}

export default withEnvelope(handler)
