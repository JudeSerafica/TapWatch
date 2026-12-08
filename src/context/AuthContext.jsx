import { createContext, useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { secureFetch } from '../lib/secureApi'
import { Capacitor } from '@capacitor/core'
import { clearUserCache } from '../lib/queryClient'

const AuthContext = createContext()

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchProfile = async (userId, authUser) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()
      
      if (error) {
        setProfile({ 
          id: userId, 
          role: 'resident', 
          full_name: authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0] || 'User' 
        })
      } else {
        setProfile(data)
      }
    } catch (error) {
      console.error('Error fetching profile:', error)
      setProfile({ id: userId, role: 'resident' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
  let initialized = false

  // If Supabase has no stored session token at all, we know immediately
  // there's no user — skip the async wait and set loading false right away.
  // This eliminates the loading flash on the /login page after sign-out.
  const hasStoredSession = Object.keys(localStorage).some(
    k => k.startsWith('sb-') && k.endsWith('-auth-token')
  )
  if (!hasStoredSession) {
    setLoading(false)
  }

  supabase.auth.getSession().then(({ data: { session } }) => {
    if (session?.user) {
      setUser(session.user)
      fetchProfile(session.user.id, session.user)
    } else {
      setLoading(false)
    }
    initialized = true
  })

  // NOTE: this callback must NOT await other Supabase calls. Supabase runs it
  // while holding its auth lock (e.g. inside setSession on login), and
  // fetchProfile's query needs that same lock → deadlock: login hangs and the
  // dashboard only appears after a page refresh. Defer the fetch instead.
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (!initialized) return
    if (session?.user) {
      setUser(session.user)
      setTimeout(() => fetchProfile(session.user.id, session.user), 0)
    } else {
      clearUserCache()
      setUser(null)
      setProfile(null)
      setLoading(false)
    }
  })

  // ── Auto-refresh when user returns to the app (tab/app resume) ──
  // Handles both browser tab switching and Android app switching.
  // Re-validates the Supabase session and re-fetches the profile
  // so the UI is always up-to-date without a manual refresh.
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) {
          setUser(session.user)
          fetchProfile(session.user.id, session.user)
        } else {
          // Session expired while app was in background — log out cleanly
          setUser(null)
          setProfile(null)
          setLoading(false)
        }
      })
    }
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)

  return () => {
    subscription.unsubscribe()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
}, [])

  const signIn = async (credentials) => {
    try {
      let result
      
      if (credentials.phone) {
        result = await supabase.auth.signInWithOtp({
          phone: credentials.phone,
        })
      } else if (credentials.email) {
        // Signed in by our server with an encrypted request, so the password
        // never shows up in the browser's network log.
        const { ok, data } = await secureFetch('/api/auth/login', {
          email: credentials.email.toLowerCase().trim(),
          password: credentials.password.trim(),
        })
        if (!ok || !data?.session) {
          throw new Error(data?.error || 'Invalid login credentials')
        }
        // Mark this tab as signed in BEFORE the session lands, so the
        // Login/AdminLogin redirect effect (user + profile → dashboard) never
        // sees the profile without this flag.
        sessionStorage.setItem('activeWebSession', '1')
        result = await supabase.auth.setSession(data.session)
      }

      if (result.error) {
        sessionStorage.removeItem('activeWebSession')
        throw result.error
      }

      // Mark this tab as having an active session so ProtectedLanding
      // will redirect to dashboard within the same tab (cleared on tab close)
      sessionStorage.setItem('activeWebSession', '1')

      return { user: result.data?.user, error: null }
    } catch (error) {
      console.error('SignIn error:', error)
      return { user: null, error: error.message || 'Invalid credentials' }
    }
  }

  const verifyOtp = async (phone, token) => {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone,
        token,
        type: 'sms',
      })
      
      if (error) throw error
      
      return { user: data.user, error: null }
    } catch (error) {
      return { user: null, error: error.message }
    }
  }

  const signUp = async (credentials) => {
    try {
      let result
      
      if (credentials.phone) {
        result = await supabase.auth.signUp({
          phone: credentials.phone.trim(),
          password: credentials.password.trim(),
          options: {
            data: {
              full_name: credentials.name.trim(),
            },
          },
        })
      } else if (credentials.email) {
        result = await supabase.auth.signUp({
          email: credentials.email.toLowerCase().trim(),
          password: credentials.password.trim(),
          options: {
            data: {
              full_name: credentials.name.trim(),
            },
          },
        })
      }

      if (result.error) throw result.error
    
      return { user: result.data?.user, error: null }
    } catch (error) {
      console.error('SignUp error:', error)
      return { user: null, error: error.message }
    }
  }

  const saveProfile = async (profileData) => {
    try {
      if (!user) throw new Error('No authenticated user')

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: profileData.fullName,
          phone: profileData.phone,
          purok: profileData.purok,
          address: profileData.address,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)

      if (error) throw error

      await fetchProfile(user.id, user)
      return { error: null }
    } catch (error) {
      // Provide a human-readable message for unique constraint violations
      if (error.code === '23505' || (error.message && error.message.includes('profiles_phone_key'))) {
        return { error: 'That contact number is already registered to another account. Please use a different number.' }
      }
      return { error: error.message }
    }
  }

  const acceptTerms = async () => {
    try {
      if (!user) throw new Error('No authenticated user')

      const now = new Date().toISOString()

      const { error } = await supabase
        .from('profiles')
        .update({ terms_accepted_at: now, updated_at: now })
        .eq('id', user.id)

      if (error) throw error

      // Refresh local profile so terms_accepted_at is available in context
      await fetchProfile(user.id, user)
      return { error: null }
    } catch (error) {
      console.error('acceptTerms error:', error)
      return { error: error.message }
    }
  }

  const markVerificationModalSeen = async () => {
    try {
      if (!user) throw new Error('No authenticated user')

      const now = new Date().toISOString()

      const { error } = await supabase
        .from('profiles')
        .update({ verification_modal_seen_at: now, updated_at: now })
        .eq('id', user.id)

      if (error) throw error

      // Refresh local profile so verification_modal_seen_at is available
      await fetchProfile(user.id, user)
      return { error: null }
    } catch (error) {
      console.error('markVerificationModalSeen error:', error)
      return { error: error.message }
    }
  }

  const signOut = async () => {
    // After sign-out, send each role back to its own login page
    // (not the Landing Page). Read the role before profile is cleared.
    const loginPath = profile?.role === 'admin' ? '/admin-login' : '/login'
    try {
      // Clear all user-specific TanStack Query cache so the next user
      // never sees the previous resident's private data.
      clearUserCache(user?.id)

      // Always clear sessionStorage — this clears activeWebSession and splashShown.
      sessionStorage.clear()

      // On web: also wipe localStorage so the Supabase token is gone from the
      // browser. When the user reopens the site, there is no stored session to
      // accidentally restore and ProtectedLanding will show the Landing Page.
      //
      // On the Capacitor APK: do NOT wipe localStorage here. We only want to
      // invalidate the current token locally; if the user signed out on purpose
      // the Supabase signOut below handles clearing the stored token. Keeping
      // localStorage intact for other app data (offline queue, prefs, etc.).
      const isNative = (() => { try { return Capacitor.isNativePlatform() } catch { return false } })()
      if (!isNative) {
        localStorage.clear()
      }

      // Clear local React state first so the UI updates immediately.
      setUser(null)
      setProfile(null)

      // 'local' scope: invalidates only this device's refresh token.
      // We no longer use 'global' scope — that would revoke tokens on every
      // other device/browser the resident is signed into, which is unexpected.
      await supabase.auth.signOut({ scope: 'local' })

      // Hard redirect so all in-memory state is fully reset.
      // replace() removes the current page from browser history.
      window.location.replace(loginPath)

      return { error: null }
    } catch (error) {
      console.error('Sign out error:', error)
      window.location.replace(loginPath)
      return { error: error.message }
    }
  }

  /** Force a fresh profile fetch from the DB — useful after DB-side changes
   *  (e.g. resident_id assigned by trigger) that the cached profile won't
   *  reflect until the next session without an explicit refresh. */
  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id, user)
  }

  return (
    <AuthContext.Provider value={{ 
      user, 
      profile, 
      signIn, 
      signUp, 
      verifyOtp,
      saveProfile,
      acceptTerms,
      markVerificationModalSeen,
      refreshProfile,
      signOut, 
      loading, 
      isAdmin: profile?.role === 'admin' 
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export default AuthContext