import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseKey)

/**
 * Collision-free realtime channel name. supabase.channel(name) returns the
 * EXISTING channel when the name is already registered (removeChannel is
 * async), and adding .on() to an already-subscribed channel throws
 * "cannot add postgres_changes callbacks ... after subscribe()".
 * Date.now() alone collides when two components mount in the same millisecond.
 */
export const uniqueChannelName = (prefix) => {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${prefix}-${id}`
}
