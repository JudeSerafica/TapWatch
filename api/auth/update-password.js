/**
 * POST /api/auth/update-password  (body arrives encrypted — see api/_lib/envelope.js)
 * Authorization: Bearer <access token of the signed-in / recovery session>
 *
 * Sets a new password for the caller so it never appears in the browser's
 * network log (replaces supabase.auth.updateUser({ password }) in the client).
 */

import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

async function handler(req, res) {
  if (handleCors(req, res)) return

  const supabase = getServiceClient()
  if (!supabase) return res.status(500).json({ error: 'Server configuration error.' })

  const auth = await requireUser(req, res, supabase)
  if (!auth) return

  const { password } = req.body || {}
  if (typeof password !== 'string' || password.length < 8)
    return res.status(400).json({ error: 'Password must be at least 8 characters.' })
  if (password.length > 72)
    return res.status(400).json({ error: 'Password must be at most 72 characters.' })

  const { error } = await supabase.auth.admin.updateUserById(auth.user.id, { password })
  if (error) {
    console.error('[UPDATE PASSWORD]', error.message)
    return res.status(400).json({ error: 'Failed to update password. Please try again.' })
  }

  return res.status(200).json({ ok: true })
}

export default withEnvelope(handler)
