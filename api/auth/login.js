/**
 * POST /api/auth/login  (body arrives encrypted — see api/_lib/envelope.js)
 *
 * Email + password sign-in done on the server so the password never appears
 * in the browser's network log. Returns the Supabase session tokens (sealed)
 * for the client to pass to supabase.auth.setSession().
 *
 * Lockout (get_login_lock / increment_login_attempts) is still driven by
 * Login.jsx / AdminLogin.jsx, unchanged.
 */

import { createClient } from '@supabase/supabase-js'
import { handleCors } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

async function handler(req, res) {
  if (handleCors(req, res)) return

  const url     = process.env.VITE_SUPABASE_URL
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    console.error('[LOGIN] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.')
    return res.status(500).json({ error: 'Server configuration error.' })
  }

  const { email, password } = req.body || {}
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
    return res.status(400).json({ error: 'Email and password are required.' })
  if (email.length > 254 || password.length > 200)
    return res.status(400).json({ error: 'Invalid login credentials' })

  // Fresh client per request: no shared session between users.
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })

  const { data, error } = await client.auth.signInWithPassword({
    email: email.toLowerCase().trim(),
    password,
  })

  if (error || !data?.session) {
    const status = error?.status && error.status >= 400 && error.status < 500 ? error.status : 400
    return res.status(status).json({
      error: error?.message || 'Invalid login credentials',
      code:  error?.code || null,
    })
  }

  return res.status(200).json({
    session: {
      access_token:  data.session.access_token,
      refresh_token: data.session.refresh_token,
    },
  })
}

export default withEnvelope(handler)
