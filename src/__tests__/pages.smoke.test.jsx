/**
 * Smoke test: renders every routed page with a fake Supabase client and a
 * fake signed-in user (resident or admin), and fails on render-time crashes:
 * undefined variables, bad property access, invalid components and
 * setState loops.
 *
 * It does NOT talk to the real database, so it cannot catch wrong queries or
 * RLS problems — only code that breaks while rendering.
 *
 * Run with:  npm test
 */
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SidebarProvider } from '../context/SidebarContext'

const ROLE = { current: 'resident' }
const now = new Date().toISOString()
const INCIDENTS = [
  { id: 'i1', user_id: 'u1', type: 'fire', status: 'pending', description: 'Smoke', location: '14.1, 121.1', purok: 'Purok 1', latitude: 14.1, longitude: 121.1, created_at: now, reporter_name: 'A', is_sos: true },
  { id: 'i2', user_id: 'u2', type: 'crime', status: 'resolved', description: 'Theft', location: '14.1, 121.1', purok: 'Purok 2', latitude: 14.1, longitude: 121.1, created_at: now, reporter_name: 'B' },
]

// ── Fake Supabase: every query chain resolves; incident tables return INCIDENTS
vi.mock('../lib/supabase', () => {
  const result = (table) => ({ data: table === 'incident_feed' || table === 'incidents' ? INCIDENTS : [], error: null, count: 0 })
  const builder = (table) => {
    const b = new Proxy({}, {
      get(_, prop) {
        if (prop === 'then') return (res, rej) => Promise.resolve(result(table)).then(res, rej)
        if (prop === 'single' || prop === 'maybeSingle') return () => Promise.resolve({ data: null, error: null })
        return () => b
      },
    })
    return b
  }
  const channel = () => { const c = { on: () => c, subscribe: () => c, unsubscribe: () => {}, send: () => {} }; return c }
  const supabase = {
    from: (t) => builder(t),
    rpc: () => builder('rpc'),
    channel,
    removeChannel: () => Promise.resolve(),
    removeAllChannels: () => {},
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: () => Promise.resolve({}),
    },
    storage: { from: () => ({ upload: () => Promise.resolve({}), getPublicUrl: () => ({ data: { publicUrl: '' } }), createSignedUrl: () => Promise.resolve({ data: { signedUrl: '' } }) }) },
    functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
  }
  return { supabase, uniqueChannelName: (p) => `${p}-x`, default: supabase }
})

// ── Fake auth: stable objects per role, like real context state
vi.mock('../context/useAuth', () => {
  const cache = {}
  return {
    useAuth: () => {
      const r = ROLE.current
      cache[r] ||= {
        user: { id: 'u1', email: 't@example.com' },
        profile: {
          id: 'u1', role: r, full_name: 'Test User', phone: '09171234567', address: 'Addr', purok: 'Purok 1',
          verification_status: 'verified', verification_modal_seen_at: now, terms_accepted_at: now, created_at: now, email: 't@example.com',
        },
        loading: false, isAdmin: r === 'admin',
        signIn: async () => ({}), signUp: async () => ({}), signOut: async () => {}, saveProfile: async () => ({}),
        acceptTerms: async () => {}, markVerificationModalSeen: async () => {}, refreshProfile: async () => {},
      }
      return cache[r]
    },
  }
})

// ── Maps and charts need a real canvas/layout engine; stub them out
vi.mock('react-leaflet', () => {
  const Pass = ({ children }) => children ?? null
  const map = new Proxy({}, { get: () => () => map })
  return { Circle: Pass, GeoJSON: () => null, MapContainer: Pass, Marker: Pass, Popup: Pass, TileLayer: () => null, useMap: () => map, useMapEvents: () => map }
})
vi.mock('react-chartjs-2', () => ({ Line: () => null, Doughnut: () => null, Bar: () => null, Pie: () => null }))

const PAGES = [
  // resident / public
  ['LandingPage', 'resident'], ['MobileIntroPage', 'resident'], ['MobileTermsPage', 'resident'], ['MobileOnboardingPage', 'resident'],
  ['Login', 'resident'], ['Signup', 'resident'], ['ProfileSetup', 'resident'], ['Dashboard', 'resident'], ['ReportIncident', 'resident'],
  ['IncidentMap', 'resident'], ['Profile', 'resident'], ['VerificationCenter', 'resident'], ['BarangayOfficialsPage', 'resident'],
  ['ForgotPassword', 'resident'], ['ResetPassword', 'resident'],
  // admin
  ['AdminLogin', 'admin'], ['AdminDashboard', 'admin'], ['AdminMap', 'admin'], ['AllReports', 'admin'], ['AnalyticsPage', 'admin'],
  ['EmergencyContacts', 'admin'], ['AdminVerificationReview', 'admin'], ['ManageUsers', 'admin'],
]

const FATAL = /UNCAUGHT|Maximum update depth|is not defined|Cannot read prop|is not a function|Element type is invalid|Too many re-renders/

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  window.matchMedia ||= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
  window.scrollTo = () => {}
  globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} }
  globalThis.IntersectionObserver ||= class { observe() {} unobserve() {} disconnect() {} }
  globalThis.Notification ||= Object.assign(function () {}, { permission: 'denied', requestPermission: async () => 'denied' })
  HTMLCanvasElement.prototype.getContext = () => null
  HTMLMediaElement.prototype.play = () => Promise.resolve()
  HTMLMediaElement.prototype.pause = () => {}
})

const origError = console.error
afterEach(() => { console.error = origError })

describe('pages render without crashing', () => {
  for (const [name, role] of PAGES) {
    it(`${name} (${role})`, async () => {
      ROLE.current = role
      const errors = []
      console.error = (...a) => { errors.push(a.map(String).join(' ')) }

      const { default: Page } = await import(`../pages/${name}.jsx`)
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, refetchInterval: false } } })
      const el = document.createElement('div')
      document.body.appendChild(el)
      const root = createRoot(el, { onUncaughtError: (e) => errors.push('UNCAUGHT ' + (e?.stack || e)) })

      await act(async () => {
        root.render(
          <QueryClientProvider client={qc}>
            <SidebarProvider>
              <MemoryRouter><Page /></MemoryRouter>
            </SidebarProvider>
          </QueryClientProvider>,
        )
      })
      // let queries resolve and effects settle
      await act(async () => { await new Promise((r) => setTimeout(r, 300)) })

      const html = el.innerHTML
      await act(async () => root.unmount())
      el.remove()
      qc.clear()

      const fatal = errors.filter((e) => FATAL.test(e))
      expect(fatal, fatal.join('\n\n')).toEqual([])
      expect(html.length).toBeGreaterThan(0)
    }, 20000)
  }
})
