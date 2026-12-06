/**
 * Shared security helpers for the Vercel serverless API.
 * Files under api/_lib are not exposed as routes by Vercel.
 */

import { createClient } from '@supabase/supabase-js'

// Comma-separated list of browser origins allowed to call the API.
// Falls back to the deployed app URL so same-origin production keeps working,
// plus the Capacitor Android/iOS WebView origins used by the APK.
const ALLOWED_ORIGINS = [
  ...(process.env.ALLOWED_ORIGINS || process.env.VITE_APP_URL || 'https://tap-watch.vercel.app').split(','),
  'https://localhost',
  'capacitor://localhost',
]
  .map(o => o.trim().replace(/\/$/, ''))
  .filter(Boolean)

/**
 * Apply restrictive CORS headers and handle preflight / method checks.
 * Returns true if the request was fully handled (caller should return).
 */
export function handleCors(req, res, { headers = 'Content-Type, Authorization' } = {}) {
  const origin = req.headers.origin
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', headers)

  if (req.method === 'OPTIONS') { res.status(204).end(); return true }
  if (req.method !== 'POST')    { res.status(405).json({ error: 'Method not allowed.' }); return true }
  return false
}

/** Service-role Supabase client (server-only). Returns null if not configured. */
export function getServiceClient() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

/**
 * Verify the caller's Supabase access token (Authorization: Bearer <jwt>).
 * Sends the error response itself and returns null on failure.
 * Options: { admin: true } additionally requires profiles.role === 'admin'.
 */
export async function requireUser(req, res, supabase, { admin = false } = {}) {
  const header = req.headers.authorization || ''
  const token  = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) { res.status(401).json({ error: 'Authentication required.' }); return null }

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) { res.status(401).json({ error: 'Invalid or expired session.' }); return null }

  const user = data.user
  if (!admin) return { user, profile: null }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, is_suspended')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError || profile?.role !== 'admin' || profile?.is_suspended) {
    res.status(403).json({ error: 'Admin access required.' })
    return null
  }
  return { user, profile }
}
