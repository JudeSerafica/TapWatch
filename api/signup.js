import { withEnvelope } from './_lib/envelope.js'
import nodemailer from 'nodemailer'
import bcrypt from 'bcryptjs'
import { randomInt } from 'crypto'
import { handleCors, getServiceClient } from './_lib/security.js'

async function handler(req, res) {
  if (handleCors(req, res)) return

  // ── Environment check ─────────────────────────────────────────────────────
  const supabase  = getServiceClient()
  const gmailUser = process.env.GMAIL_USER
  const gmailPass = process.env.GMAIL_APP_PASSWORD

  if (!supabase || !gmailUser || !gmailPass) {
    console.error('[SIGNUP] Missing Supabase or Gmail credentials.')
    return res.status(500).json({ error: 'Server configuration error.' })
  }

  const { email, password } = req.body || {}
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
    return res.status(400).json({ error: 'Email and password are required.' })
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters.' })

  const emailLower = email.toLowerCase().trim()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLower) || emailLower.length > 254)
    return res.status(400).json({ error: 'Please enter a valid email address.' })

  // ── Rate limit: 30 seconds between requests ───────────────────────────────
  const { data: existing } = await supabase
    .from('otp_codes')
    .select('created_at')
    .eq('email', emailLower)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existing) {
    const diff = Date.now() - new Date(existing.created_at).getTime()
    if (diff < 30000) {
      const waitSeconds = Math.ceil((30000 - diff) / 1000)
      return res.status(429).json({ error: `Please wait ${waitSeconds} seconds before requesting another code.` })
    }
  }

  // ── Generate OTP (CSPRNG) and store it with a password HASH, never plaintext
  const code         = (100000 + randomInt(900000)).toString()
  const expiresAt    = new Date(Date.now() + 5 * 60 * 1000).toISOString()
  const passwordHash = await bcrypt.hash(password, 10)

  await supabase.from('otp_codes').delete().eq('email', emailLower)
  const { error: insertError } = await supabase.from('otp_codes').insert({
    email: emailLower,
    code,
    password: passwordHash,
    expires_at: expiresAt,
  })

  if (insertError) {
    console.error('[OTP INSERT ERROR]', insertError.message)
    return res.status(500).json({ error: 'Unable to send verification code. Please try again.' })
  }

  console.log(`[OTP] code issued for ${emailLower}`)

  // ── Send email via Gmail (SMTP via Nodemailer) ────────────────────────────
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    })

    await transporter.sendMail({
      from: `"Tap-Watch" <${gmailUser}>`,
      to: emailLower,
      subject: 'Your Tap-Watch Verification Code',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:32px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="color:#1d4ed8;margin-bottom:8px;">Tap-Watch</h2>
          <p style="color:#374151;font-size:15px;">Your verification code is:</p>
          <div style="font-size:42px;font-weight:bold;letter-spacing:12px;color:#1d4ed8;margin:24px 0;">${code}</div>
          <p style="color:#6b7280;font-size:13px;">This code expires in <strong>5 minutes</strong>.</p>
          <p style="color:#6b7280;font-size:13px;">If you did not request this, you can safely ignore this email.</p>
          <hr style="margin:24px 0;border-color:#e5e7eb;"/>
          <p style="color:#9ca3af;font-size:12px;">Barangay East Tapinac — Community Emergency Monitoring System</p>
        </div>
      `,
    })

    console.log(`[EMAIL SENT] ${emailLower} via Gmail`)
    return res.status(200).json({ message: 'Verification code sent to your email.' })

  } catch (err) {
    console.error('[GMAIL ERROR]', err.message)
    await supabase.from('otp_codes').delete().eq('email', emailLower)
    return res.status(500).json({ error: 'Unable to send verification code. Please try again.' })
  }
}

export default withEnvelope(handler)
