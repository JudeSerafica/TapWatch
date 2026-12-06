import { handleCors, getServiceClient, requireUser } from '../_lib/security.js'
import { withEnvelope } from '../_lib/envelope.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function handler(req, res) {
  if (handleCors(req, res)) return

  // ── Credentials ───────────────────────────────────────────────────────────
  const supabase = getServiceClient()
  if (!supabase) {
    console.error('[DELETE USER] Missing Supabase credentials.')
    return res.status(500).json({ error: 'Server configuration error.' })
  }

  // ── Caller must be an authenticated, non-suspended admin ──────────────────
  const caller = await requireUser(req, res, supabase, { admin: true })
  if (!caller) return

  // ── Validate payload ──────────────────────────────────────────────────────
  const { userId } = req.body || {}
  if (!userId || typeof userId !== 'string' || !UUID_RE.test(userId)) {
    return res.status(400).json({ error: 'A valid userId is required.' })
  }
  if (userId === caller.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' })
  }

  try {
    // ── 1. Delete from Supabase Auth (auth.users) ─────────────────────────
    const { error: authError } = await supabase.auth.admin.deleteUser(userId)
    if (authError) {
      console.error('[DELETE USER] Auth delete error:', authError.message)
      return res.status(500).json({ error: 'Failed to delete user from auth.' })
    }

    // ── 2. Explicitly delete profile row (safety net — auth cascade may vary)
    const { error: profileError } = await supabase
      .from('profiles')
      .delete()
      .eq('id', userId)

    if (profileError) {
      // Non-fatal: auth row is gone; log and continue
      console.warn('[DELETE USER] Profile delete warning:', profileError.message)
    }

    console.log(`[DELETE USER] User ${userId} permanently deleted by admin ${caller.user.id}.`)
    return res.status(200).json({ message: 'User permanently deleted.' })

  } catch (err) {
    console.error('[DELETE USER] Unexpected error:', err.message)
    return res.status(500).json({ error: 'Failed to delete user. Please try again.' })
  }
}

export default withEnvelope(handler)
