/**
 * Single Vercel function for all phone-auth endpoints.
 *
 * The Hobby plan allows at most 12 serverless functions per deployment, so
 * the five /api/phone/* endpoints share this one function. vercel.json
 * rewrites /api/phone/<action> → /api/phone?action=<action>, and the real
 * handlers live in api/_lib/phone/ (folders starting with "_" are not
 * deployed as functions). Each handler still does its own CORS, method check
 * and envelope decryption.
 *
 * Local dev (server.js) defines the same routes directly and does not use
 * this file.
 */

import sendOtp from './_lib/phone/send-otp.js'
import verifyOtp from './_lib/phone/verify-otp.js'
import signup from './_lib/phone/signup.js'
import verifySignup from './_lib/phone/verify-signup.js'
import resendSignup from './_lib/phone/resend-signup.js'

const HANDLERS = {
  'send-otp': sendOtp,
  'verify-otp': verifyOtp,
  'signup': signup,
  'verify-signup': verifySignup,
  'resend-signup': resendSignup,
}

export default async function handler(req, res) {
  const action = String(req.query?.action || '')
  const run = Object.hasOwn(HANDLERS, action) ? HANDLERS[action] : null
  if (!run) return res.status(404).json({ error: 'Not found' })
  return run(req, res)
}
