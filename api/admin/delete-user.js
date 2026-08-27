import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') return res.status(200).end()
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' })

  // ── Credentials ───────────────────────────────────────────────────────────
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const serviceKey  = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    console.error('[DELETE USER] Missing Supabase credentials.')
    return res.status(500).json({ error: 'Server configuration error: Supabase credentials missing.' })
  }

  // ── Validate payload ──────────────────────────────────────────────────────
  const { userId } = req.body || {}
  if (!userId || typeof userId !== 'string') {
    return res.status(400).json({ error: 'userId is required.' })
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })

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

    console.log(`[DELETE USER] User ${userId} permanently deleted.`)
    return res.status(200).json({ message: 'User permanently deleted.' })

  } catch (err) {
    console.error('[DELETE USER] Unexpected error:', err.message)
    return res.status(500).json({ error: 'Failed to delete user. Please try again.' })
  }
}
