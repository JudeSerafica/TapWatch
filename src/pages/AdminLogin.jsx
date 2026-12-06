import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { supabase } from '../lib/supabase'
import { Capacitor } from '@capacitor/core'
import { FaShieldAlt, FaEye, FaEyeSlash, FaLock, FaUserCircle, FaBan } from 'react-icons/fa'

/* ── Friendly error mapping ── */
const USER_MESSAGES = {
  'Invalid login credentials': 'Incorrect email or password.',
  'Email not confirmed': 'Please verify your email before signing in.',
  'Too many requests': 'Too many attempts. Please wait a moment and try again.',
}
const friendlyError = (err) => {
  if (!err) return 'Something went wrong. Please try again.'
  const msg = typeof err === 'string' ? err : (err.message || '')
  for (const [key, friendly] of Object.entries(USER_MESSAGES)) {
    if (msg.includes(key)) return friendly
  }
  return 'Something went wrong. Please try again.'
}

/* ── Login-attempt constants ── */
const MAX_ATTEMPTS    = 4
const LOCKOUT_MINUTES = 30

/* ── Format a locked_until timestamp into a human-readable countdown ── */
function formatUnlockTime(lockedUntil) {
  if (!lockedUntil) return ''
  const diff = new Date(lockedUntil).getTime() - Date.now()
  if (diff <= 0) return ''
  const mins = Math.ceil(diff / 60000)
  return mins <= 1 ? 'less than a minute' : `${mins} minutes`
}

/* ── sessionStorage fallback counter (used when DB migration not yet run) ──
   Key: `la:<email>`  →  JSON { attempts, lockedUntil }
   Persists across page refreshes within the same tab session.           ── */
const SESSION_KEY = (email) => `la:${email}`

function sessionGetAttempts(email) {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY(email))
    if (!raw) return { attempts: 0, lockedUntil: null }
    const obj = JSON.parse(raw)
    if (obj.lockedUntil && new Date(obj.lockedUntil).getTime() <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY(email))
      return { attempts: 0, lockedUntil: null }
    }
    return obj
  } catch { return { attempts: 0, lockedUntil: null } }
}

function sessionIncrementAttempts(email) {
  const current = sessionGetAttempts(email)
  const attempts = current.attempts + 1
  const lockedUntil = attempts >= MAX_ATTEMPTS
    ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
    : null
  try {
    sessionStorage.setItem(SESSION_KEY(email), JSON.stringify({ attempts, lockedUntil }))
  } catch { /* ignore */ }
  return { attempts, lockedUntil }
}

function sessionResetAttempts(email) {
  try { sessionStorage.removeItem(SESSION_KEY(email)) } catch { /* ignore */ }
}

export default function AdminLogin() {
  const navigate = useNavigate()
  const { signIn, user, profile, loading } = useAuth()
  const [form, setForm]             = useState({ email: '', password: '' })
  const [error, setError]           = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [wrongPortal, setWrongPortal]   = useState(false)
  const [lockedMsg, setLockedMsg]       = useState('') // account locked banner
  const [attemptsLeft, setAttemptsLeft] = useState(null) // warning counter

  // Redirect already-signed-in admins to the admin dashboard.
  // On the Capacitor APK: always redirect (session persists across app closes).
  // On web browser: only redirect if there is an active session in this tab,
  // so a stale localStorage session doesn't bypass the landing page requirement.
  useEffect(() => {
    if (!loading && user && profile && profile.role === 'admin') {
      const isNative = (() => { try { return Capacitor.isNativePlatform() } catch { return false } })()
      const hasActiveSession = !!sessionStorage.getItem('activeWebSession')
      if (isNative || hasActiveSession) {
        navigate('/admin', { replace: true })
      }
    }
  }, [user, profile, loading, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setWrongPortal(false)
    setLockedMsg('')
    setSubmitting(true)

    try {
      const email = form.email.trim().toLowerCase()

      // Step 1: Lockout check BEFORE creating any session — DB first (reveals
      // only the lock time, never role or profile data), session fallback
      let dbLockedUntil = null
      try {
        const { data: lockData } = await supabase.rpc('get_login_lock', { p_email: email })
        dbLockedUntil = lockData || null
      } catch { /* fall back to session counter */ }

      const sessionState  = sessionGetAttempts(email)
      const dbLocked      = dbLockedUntil && new Date(dbLockedUntil).getTime() > Date.now()
      const sessionLocked = sessionState.lockedUntil && new Date(sessionState.lockedUntil).getTime() > Date.now()

      if (dbLocked || sessionLocked) {
        setSubmitting(false)
        const lockTime = dbLocked ? dbLockedUntil : sessionState.lockedUntil
        const timeLeft = formatUnlockTime(lockTime)
        setLockedMsg(
          `Too many failed login attempts. Please try again${timeLeft ? ` in ${timeLeft}` : ' later'}.`
        )
        return
      }

      // Step 2: Attempt sign-in (role is checked on the user's own profile after)
      const { error: signInError } = await signIn({ email, password: form.password.trim() })

      if (signInError) {
        // Try DB increment first; fall back to sessionStorage if RPC unavailable
        let newAttempts    = null
        let newLockedUntil = null

        try {
          const { data: attemptData, error: rpcError } = await supabase
            .rpc('increment_login_attempts', { p_email: email })

          if (!rpcError && attemptData?.[0]) {
            newAttempts    = attemptData[0].attempts
            newLockedUntil = attemptData[0].locked_until
          } else {
            const fallback = sessionIncrementAttempts(email)
            newAttempts    = fallback.attempts
            newLockedUntil = fallback.lockedUntil
          }
        } catch {
          const fallback = sessionIncrementAttempts(email)
          newAttempts    = fallback.attempts
          newLockedUntil = fallback.lockedUntil
        }

        setSubmitting(false)

        if (newLockedUntil && new Date(newLockedUntil).getTime() > Date.now()) {
          setAttemptsLeft(0)
          setLockedMsg(`Too many failed login attempts. Please try again in ${LOCKOUT_MINUTES} minutes.`)
          setError('')
        } else {
          const remaining = newAttempts !== null ? MAX_ATTEMPTS - newAttempts : null
          setAttemptsLeft(remaining !== null && remaining > 0 ? remaining : null)
          setError(friendlyError(signInError))
        }
        return
      }

      // ── Success: reset counters ───────────────────────────────────────────
      sessionResetAttempts(email)
      try { await supabase.rpc('reset_login_attempts', { p_email: email }) } catch { /* non-critical */ }
      setAttemptsLeft(null)

      // Wrong portal — resident trying admin portal
      const { data: { user: signedInUser } } = await supabase.auth.getUser()
      const { data: profileRow } = signedInUser
        ? await supabase.from('profiles').select('role').eq('id', signedInUser.id).maybeSingle()
        : { data: null }

      if (profileRow?.role !== 'admin') {
        await supabase.auth.signOut()
        setSubmitting(false)
        setWrongPortal(true)
        return
      }

      setSubmitting(false)
      // AuthContext updates profile → useEffect redirects to /admin

    } catch {
      setSubmitting(false)
      setError('An unexpected error occurred. Please try again.')
    }
  }

  if (loading) return null

  return (
    <div
      className="min-h-screen w-screen flex items-center justify-center px-4 bg-gray-900"
      style={{ backgroundImage: "url('/background.jpg')", backgroundSize: '100% 100%' }}
    >
      {/* Dark overlay */}
      <div className="absolute inset-0 bg-gray-900/70 backdrop-blur-sm" />

      <div className="relative z-10 w-full max-w-md">
        {/* Header badge */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-16 h-16 rounded-full bg-blue-700 flex items-center justify-center shadow-lg mb-3 border-2 border-blue-400">
            <FaShieldAlt className="text-white text-3xl" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Admin Portal</h1>
          <p className="text-blue-300 text-sm mt-1">TapWatch — Barangay East Tapinac</p>
        </div>

        <div className="bg-white rounded-xl shadow-2xl overflow-hidden border border-gray-200">
          {/* Top accent bar */}
          <div className="h-1.5 bg-gradient-to-r from-blue-700 via-blue-500 to-blue-700" />

          <div className="p-6 sm:p-8">
            <div className="mb-6 flex items-center gap-2">
              <FaLock className="text-blue-700 text-sm" />
              <span className="text-sm font-semibold uppercase tracking-widest text-blue-700">
                Restricted Access
              </span>
            </div>

            <h2 className="text-xl font-bold text-gray-900 mb-1">Administrator Log In</h2>
            <p className="text-gray-500 text-sm mb-6">
              Authorized personnel only. All access is monitored and logged.
            </p>

            {/* ── Account locked banner ── */}
            {lockedMsg ? (
              <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-orange-500 flex items-center justify-center flex-shrink-0">
                    <FaBan className="text-white text-sm" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-orange-900 mb-1">Account Temporarily Locked</p>
                    <p className="text-xs text-orange-800 leading-relaxed">{lockedMsg}</p>
                  </div>
                </div>
              </div>
            ) : wrongPortal ? (
              /* ── Wrong portal banner ── */
              <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-amber-500 flex items-center justify-center flex-shrink-0">
                    <FaUserCircle className="text-white text-lg" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-amber-900 mb-0.5">Resident Account Detected</p>
                    <p className="text-xs text-amber-800 leading-relaxed mb-3">
                      This account is registered as a resident. Please use the Resident Login to access your account.
                    </p>
                    <button
                      onClick={() => navigate('/login')}
                      className="w-full py-2 bg-amber-500 text-white text-sm font-semibold rounded-lg hover:bg-amber-600 transition"
                    >
                      Go to Resident Login →
                    </button>
                    <button
                      onClick={() => { setWrongPortal(false); setForm({ email: '', password: '' }) }}
                      className="w-full mt-2 py-1.5 text-xs text-amber-700 hover:text-amber-900 font-medium transition"
                    >
                      Use a different account
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Error banner */}
                {error && (
                  <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
                    <span className="mt-0.5">⚠</span>
                    <span>{error}</span>
                  </div>
                )}

                {/* Attempts-remaining warning */}
                {attemptsLeft !== null && attemptsLeft > 0 && (
                  <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-start gap-2">
                    <span className="mt-0.5 flex-shrink-0">⚠</span>
                    <span>
                      {attemptsLeft === 1
                        ? '1 attempt remaining before this account is temporarily locked.'
                        : `${attemptsLeft} attempts remaining before this account is temporarily locked.`}
                    </span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">Admin Email</label>
                    <input
                      type="email"
                      required
                      autoComplete="username"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm bg-gray-50"
                      placeholder="admin@eastTapinac.gov"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm font-medium text-gray-700">Password</label>
                      <button
                        type="button"
                        onClick={() => navigate('/forgot-password')}
                        className="text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        className="w-full px-4 py-2.5 pr-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm bg-gray-50"
                        placeholder="Enter your password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                        tabIndex={-1}
                      >
                        {showPassword ? <FaEyeSlash /> : <FaEye />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !!lockedMsg}
                    className="w-full py-3 bg-blue-700 text-white rounded-lg font-semibold hover:bg-blue-800 disabled:opacity-50 transition-colors mt-2 shadow-md flex items-center justify-center gap-2"
                  >
                    {submitting && (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    )}
                    {submitting ? 'Signing in…' : 'Log In to Admin Portal'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>

        {/* Back links */}
        <div className="flex items-center justify-center gap-4 mt-5">
          <button onClick={() => navigate('/')} className="text-sm text-white hover:text-white/80 transition-colors">
            ← Back to Home
          </button>
          <span className="text-white/30">|</span>
          <button onClick={() => navigate('/login')} className="text-sm text-white/70 hover:text-white transition-colors">
            Resident Login
          </button>
        </div>
      </div>
    </div>
  )
}
