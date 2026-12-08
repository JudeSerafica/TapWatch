/**
 * Tap-Watch — App resume manager
 *
 * Keeps the app live after the user leaves and comes back (switches browser
 * tab, minimises the window, sends the Android app to the background, or
 * loses and regains internet) so no manual reload is ever needed.
 *
 * Why this is needed:
 *  - Browsers throttle hidden tabs, and Capacitor pauses ALL JavaScript timers
 *    while the Android app is in the background. The realtime websocket stops
 *    sending heartbeats, so the server drops it, but the app may still think
 *    it is connected ("zombie" socket) and silently miss every update.
 *  - Updates that happened while the app was hidden are never replayed by
 *    realtime, so the data on screen would be out of date.
 *
 * On resume this module:
 *  1. Makes sure the login session is valid (refreshing an expired token).
 *  2. Reconnects the realtime socket (forced after a long absence); the
 *     existing channels rejoin automatically once it is open again.
 *  3. Refetches every query that is on screen, to catch up on missed changes.
 *  4. Notifies components that keep their own state (see onAppResume).
 */

import { supabase } from './supabase'
import { queryClient } from './queryClient'

// Away at least this long: assume the socket may be dead and rebuild it.
const FORCE_RECONNECT_AFTER_MS = 10_000
// Ignore duplicate resume signals (visibilitychange + resume + online fire together).
const RESUME_DEBOUNCE_MS = 1_500

const listeners = new Set()
let hiddenAt = null
let lastResumeAt = 0
let installed = false

/**
 * Run `callback` whenever the user comes back to the app.
 * Use it in components that load data into their own state (not React Query).
 * @returns {() => void} unsubscribe function, suitable as a useEffect cleanup
 */
export function onAppResume(callback) {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

async function reconnectRealtime(force) {
  const realtime = supabase.realtime
  // Nothing to keep alive (e.g. logged out): don't open an idle socket.
  if (realtime.getChannels().length === 0) return
  try {
    if (force && realtime.isConnected()) {
      // Closing marks every channel as errored; each one rejoins as soon as
      // the new connection opens.
      await realtime.disconnect()
    }
    realtime.connect()
  } catch (err) {
    console.warn('[resume] realtime reconnect failed:', err?.message)
  }
}

async function handleResume(reason) {
  const now = Date.now()
  if (now - lastResumeAt < RESUME_DEBOUNCE_MS) return
  lastResumeAt = now

  const awayMs = hiddenAt ? now - hiddenAt : 0
  hiddenAt = null

  // 1. Valid session first, so the refetches below don't fail with an expired token.
  let session = null
  try {
    session = (await supabase.auth.getSession()).data.session
  } catch {
    // Network may still be coming back; the steps below retry on their own.
  }

  if (session) {
    // 2. Realtime back on (forced when the socket was likely dropped while away).
    await reconnectRealtime(awayMs >= FORCE_RECONNECT_AFTER_MS || reason === 'online')
    // 3. Catch up on anything that changed while the app was hidden.
    queryClient.invalidateQueries({ refetchType: 'active' })
  }

  // 4. Components with their own state.
  listeners.forEach((callback) => {
    try {
      callback({ reason, awayMs })
    } catch (err) {
      console.warn('[resume] listener failed:', err?.message)
    }
  })
}

function markHidden() {
  if (!hiddenAt) hiddenAt = Date.now()
}

/** Install the global listeners once, at app start-up. */
export function installAppResume() {
  if (installed || typeof window === 'undefined') return
  installed = true

  // Browser tab hidden/shown, window minimised, and (usually) Android WebView.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') markHidden()
    else handleResume('visible')
  })

  // Capacitor (Android app) lifecycle events: sent even when visibilitychange is not.
  document.addEventListener('pause', markHidden)
  document.addEventListener('resume', () => handleResume('resume'))

  // Page restored from the back/forward cache.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) handleResume('pageshow')
  })

  // Internet came back.
  window.addEventListener('offline', markHidden)
  window.addEventListener('online', () => handleResume('online'))
}
