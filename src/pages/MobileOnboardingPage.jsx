import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'

/* ─────────────────────────────────────────────────────────────────────────
   Mobile Onboarding — 3-slide swipeable carousel
   Slide 1 : Feature list  (original design)
   Slide 2 : SOS illustrated screen
   Slide 3 : Report Incident illustrated screen
   ───────────────────────────────────────────────────────────────────────── */

const TOTAL = 3

export default function MobileOnboardingPage() {
  const navigate  = useNavigate()
  const [current, setCurrent] = useState(0)

  /* ── swipe detection ── */
  const touchStartX = useRef(null)

  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX }
  const onTouchEnd   = (e) => {
    if (touchStartX.current === null) return
    const dx = e.changedTouches[0].clientX - touchStartX.current
    touchStartX.current = null
    if (Math.abs(dx) < 40) return          // ignore tiny movements
    if (dx < 0 && current < TOTAL - 1) setCurrent(c => c + 1)
    if (dx > 0 && current > 0)            setCurrent(c => c - 1)
  }

  const handleNext = () => {
    if (current < TOTAL - 1) setCurrent(c => c + 1)
    else navigate('/dashboard', { replace: true })
  }

  return (
    <div
      className="flex flex-col min-h-screen bg-white select-none overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* ── Skip ── */}
      <div className="px-5 pt-12 flex justify-end flex-shrink-0">
        <button
          onClick={() => navigate('/dashboard', { replace: true })}
          className="text-sm text-gray-400 font-medium px-3 py-1"
        >
          Skip
        </button>
      </div>

      {/* ── Slide content ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {current === 0 && <Slide1 />}
        {current === 1 && <Slide2 />}
        {current === 2 && <Slide3 />}
      </div>

      {/* ── Footer: dots + Next ── */}
      <div className="px-5 pt-4 pb-10 flex-shrink-0">
        <div className="flex items-center justify-center gap-2 mb-5">
          {Array.from({ length: TOTAL }).map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`rounded-full transition-all duration-300 ${
                i === current ? 'w-6 h-2.5 bg-blue-600' : 'w-2.5 h-2.5 bg-gray-200'
              }`}
            />
          ))}
        </div>

        <button
          onClick={handleNext}
          className="w-full py-4 bg-blue-600 text-white font-bold text-[15px] rounded-2xl shadow-lg shadow-blue-200 active:scale-95 transition-all flex items-center justify-center gap-2"
        >
          {current < TOTAL - 1 ? (
            <>Next <span className="text-lg">→</span></>
          ) : (
            'Get Started'
          )}
        </button>
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   SLIDE 1 — What you can do with Tap-Watch  (feature list)
   ══════════════════════════════════════════════════════════════════════════ */
function Slide1() {
  const features = [
    { icon: <ReportIcon />, title: 'Report Incidents',  desc: 'Easily report crime, accident, fire, flood, and more.' },
    { icon: <SOSIcon    />, title: 'SOS Emergency',     desc: 'Send SOS alerts with your location instantly.' },
    { icon: <MapIcon    />, title: 'Live Incident Map', desc: 'View real-time incidents around East Tapinac.' },
    { icon: <AlertIcon  />, title: 'Community Alerts',  desc: 'Stay informed with the latest updates.' },
  ]

  return (
    <>
      <div className="px-6 pt-2 pb-6">
        <h1 className="text-[26px] font-extrabold text-gray-900 leading-tight">
          What you can do{'\n'}with Tap-Watch
        </h1>
      </div>
      <div className="flex-1 px-5 space-y-5 overflow-y-auto pb-2">
        {features.map((feat, i) => (
          <div key={i} className="flex items-start gap-4">
            <div className="flex-shrink-0">{feat.icon}</div>
            <div>
              <p className="text-[15px] font-bold text-gray-900 leading-snug">{feat.title}</p>
              <p className="text-sm text-blue-600 leading-relaxed mt-0.5">{feat.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   SLIDE 2 — SOS when every second counts
   ══════════════════════════════════════════════════════════════════════════ */
function Slide2() {
  return (
    <>
      {/* Headline */}
      <div className="px-6 pt-2 pb-4">
        <h1 className="text-[26px] font-extrabold text-gray-900 leading-tight">
          SOS when every{'\n'}second counts
        </h1>
        <p className="text-sm text-gray-500 mt-2 leading-relaxed">
          Send SOS alerts with your location instantly and get help faster.
        </p>
      </div>

      {/* Illustration area */}
      <div className="flex-1 flex items-center justify-center relative px-6 pb-2">

        {/* Background blob */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-72 h-72 rounded-full bg-red-50 opacity-70" />
        </div>

        {/* Floating shield (left) */}
        <div className="absolute left-4 top-1/2 -translate-y-8 z-10">
          <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center shadow-md">
            <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6">
              <path d="M14 4L6 7.5v7c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11v-7L14 4z" fill="#EF4444" />
              <path d="M11 14l2 2 4-4" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>

        {/* Floating bell (right) */}
        <div className="absolute right-4 bottom-1/3 z-10">
          <div className="w-11 h-11 rounded-full bg-red-100 flex items-center justify-center shadow-md">
            <svg viewBox="0 0 28 28" fill="none" className="w-6 h-6">
              <path d="M14 5C10.13 5 7 8.13 7 12v6l-2 2h18l-2-2v-6c0-3.87-3.13-7-7-7z" fill="#EF4444" />
              <path d="M11.5 20.5a2.5 2.5 0 005 0" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
        </div>

        {/* Floating arrow (top-right) */}
        <div className="absolute right-8 top-4 z-10">
          <svg viewBox="0 0 24 24" fill="none" className="w-8 h-8">
            <path d="M4 12l14-8-4 8 4 8-14-8z" fill="#EF4444" opacity="0.7" />
          </svg>
        </div>

        {/* Phone mockup */}
        <div className="relative z-20 w-[200px]">
          {/* Phone frame */}
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden">
            {/* Status bar */}
            <div className="bg-gray-50 px-3 py-2 flex items-center border-b border-gray-100">
              <span className="text-gray-400 text-xs mr-auto">‹</span>
              <span className="text-[11px] font-semibold text-gray-700 mx-auto">SOS Emergency</span>
              <span className="w-4" />
            </div>

            {/* Map background */}
            <div className="relative bg-gradient-to-b from-green-100 via-blue-50 to-green-100 h-40 overflow-hidden">
              {/* Fake map roads */}
              <svg className="absolute inset-0 w-full h-full opacity-40" viewBox="0 0 200 160">
                <line x1="0" y1="80" x2="200" y2="80" stroke="#94a3b8" strokeWidth="8" />
                <line x1="100" y1="0" x2="100" y2="160" stroke="#94a3b8" strokeWidth="6" />
                <line x1="0" y1="40" x2="200" y2="110" stroke="#94a3b8" strokeWidth="4" />
                <rect x="20" y="20" width="40" height="30" rx="4" fill="#cbd5e1" />
                <rect x="130" y="50" width="50" height="35" rx="4" fill="#cbd5e1" />
                <rect x="60" y="90" width="35" height="45" rx="4" fill="#cbd5e1" />
              </svg>

              {/* Pulsing SOS button */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative">
                  <div className="absolute inset-0 rounded-full bg-red-400 opacity-30 scale-150 animate-ping" />
                  <div className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center shadow-lg z-10 relative">
                    <span className="text-white font-black text-sm tracking-wider">SOS</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom label */}
            <div className="px-3 py-2 bg-white">
              <p className="text-[9px] text-gray-500 leading-tight">Your location will be shared with barangay officials and responders.</p>
              <p className="text-[9px] text-blue-600 font-medium mt-0.5">📍 East Tapinac, Olongapo City</p>
            </div>
          </div>
        </div>
      </div>

      {/* Safety card */}
      <div className="mx-5 mb-2 bg-red-50 rounded-2xl px-4 py-3 flex items-center gap-3 border border-red-100">
        <span className="text-2xl">🚨</span>
        <div>
          <p className="text-sm font-bold text-gray-900">Your safety is our priority.</p>
          <p className="text-xs text-gray-500">We're here to respond, 24/7.</p>
        </div>
      </div>
    </>
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   SLIDE 3 — Report incidents in just a few taps
   ══════════════════════════════════════════════════════════════════════════ */
function Slide3() {
  const incidentTypes = [
    { label: 'Crime',    emoji: '🦹' },
    { label: 'Accident', emoji: '🚗' },
    { label: 'Fire',     emoji: '🔥' },
    { label: 'Flood',    emoji: '🌊' },
    { label: 'More',     emoji: '···' },
  ]

  return (
    <>
      {/* Headline */}
      <div className="px-6 pt-2 pb-4">
        <h1 className="text-[26px] font-extrabold text-gray-900 leading-tight">
          Report incidents{'\n'}in just a few taps
        </h1>
        <p className="text-sm text-gray-500 mt-2 leading-relaxed">
          Pin the location, add details, upload photos, and submit. We'll take care of the rest.
        </p>
      </div>

      {/* Illustration area */}
      <div className="flex-1 flex items-center justify-center relative px-6 pb-2">

        {/* Background blob */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-72 h-64 rounded-[50%] bg-blue-50 opacity-80" />
        </div>

        {/* Decorative dots (top-right) */}
        <div className="absolute right-4 top-2 grid grid-cols-4 gap-1 opacity-30 pointer-events-none">
          {Array.from({ length: 16 }).map((_, i) => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-blue-400" />
          ))}
        </div>

        {/* Decorative dots (bottom-left) */}
        <div className="absolute left-4 bottom-8 grid grid-cols-3 gap-1 opacity-20 pointer-events-none">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="w-1.5 h-1.5 rounded-full bg-blue-400" />
          ))}
        </div>

        {/* Phone mockup */}
        <div className="relative z-20 w-[200px]">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden">
            {/* Header */}
            <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-b border-gray-100">
              <span className="text-gray-400 text-xs">‹</span>
              <span className="text-[11px] font-semibold text-gray-700">New Incident</span>
              <svg viewBox="0 0 20 20" fill="none" className="w-4 h-4">
                <path d="M3 5h14M3 10h14M3 15h14" stroke="#6b7280" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>

            {/* Mini map */}
            <div className="relative bg-gradient-to-b from-green-100 via-blue-50 to-green-100 h-20 overflow-hidden">
              <svg className="absolute inset-0 w-full h-full opacity-40" viewBox="0 0 200 80">
                <line x1="0" y1="40" x2="200" y2="40" stroke="#94a3b8" strokeWidth="8" />
                <line x1="100" y1="0" x2="100" y2="80" stroke="#94a3b8" strokeWidth="6" />
                <rect x="10" y="5" width="40" height="25" rx="3" fill="#cbd5e1" />
                <rect x="120" y="45" width="50" height="25" rx="3" fill="#cbd5e1" />
              </svg>
              {/* Pin */}
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="relative">
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-2 rounded-full bg-blue-400 opacity-30 blur-sm" />
                  <div className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center shadow-md relative z-10">
                    <div className="w-2 h-2 rounded-full bg-white" />
                  </div>
                  <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[8px] border-l-transparent border-r-transparent border-t-red-500 mx-auto -mt-0.5" />
                </div>
              </div>
            </div>

            {/* Form area */}
            <div className="px-2.5 py-2 space-y-2 bg-white">
              {/* Incident type */}
              <p className="text-[9px] font-bold text-gray-700">Incident Type</p>
              <div className="flex gap-1.5 overflow-hidden">
                {incidentTypes.map((t, i) => (
                  <div key={i} className={`flex flex-col items-center gap-0.5 flex-shrink-0 ${i === 0 ? '' : ''}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] ${i === 0 ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}>
                      {i === 0 ? '🦹' : t.emoji}
                    </div>
                    <span className="text-[7px] text-gray-500">{t.label}</span>
                  </div>
                ))}
              </div>

              {/* Description */}
              <p className="text-[9px] font-bold text-gray-700">Description</p>
              <div className="border border-gray-200 rounded-lg px-2 py-1.5 bg-gray-50">
                <p className="text-[8px] text-gray-400">Enter incident details...</p>
              </div>

              {/* Photos row */}
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <p className="text-[9px] font-bold text-gray-700 mb-1">Photos / Videos</p>
                  <div className="border border-dashed border-gray-300 rounded-lg px-2 py-1.5 flex items-center gap-1">
                    <span className="text-[10px]">📷</span>
                    <span className="text-[8px] text-gray-400">Add photo or video</span>
                  </div>
                </div>
                {/* Thumbnail */}
                <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-green-200 to-green-400 overflow-hidden flex-shrink-0 relative">
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent to-green-700 opacity-30" />
                  <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-white/80 flex items-center justify-center">
                    <span className="text-[8px]">☁️</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Safety card */}
      <div className="mx-5 mb-2 bg-blue-50 rounded-2xl px-4 py-3 flex items-center gap-3 border border-blue-100">
        <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center flex-shrink-0">
          <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
            <path d="M12 3L4 6.5v7c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11v-7L12 3z" fill="white" opacity="0.9" />
            <path d="M9 12l2 2 4-4" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="text-sm font-bold text-gray-800 leading-snug">
          Your report helps us build<br />
          <span className="font-normal text-gray-500 text-xs">a safer East Tapinac.</span>
        </p>
      </div>
    </>
  )
}

/* ══════════════════════════════════════════════════════════════════════════
   Icon components (used by Slide 1)
   ══════════════════════════════════════════════════════════════════════════ */

function FeatureBox({ bg, children }) {
  return (
    <div className={`w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${bg}`}>
      {children}
    </div>
  )
}

function ReportIcon() {
  return (
    <FeatureBox bg="bg-blue-600">
      <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7">
        <rect x="5" y="3" width="18" height="22" rx="3" stroke="white" strokeWidth="1.8" />
        <path d="M9 9h10M9 13h10M9 17h6" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="20" cy="20" r="5" fill="#1D4ED8" />
        <path d="M18.5 20l1.2 1.2 2-2" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </FeatureBox>
  )
}

function SOSIcon() {
  return (
    <FeatureBox bg="bg-red-500">
      <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7">
        <circle cx="14" cy="14" r="9" stroke="white" strokeWidth="1.8" />
        <path d="M14 10v4" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="14" cy="18.5" r="1.2" fill="white" />
      </svg>
    </FeatureBox>
  )
}

function MapIcon() {
  return (
    <FeatureBox bg="bg-green-600">
      <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7">
        <path d="M5 8l7-3 6 3 5-3v15l-5 3-6-3-7 3V8z" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M12 5v15M18 8v15" stroke="white" strokeWidth="1.4" strokeDasharray="2 2" />
      </svg>
    </FeatureBox>
  )
}

function AlertIcon() {
  return (
    <FeatureBox bg="bg-blue-500">
      <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7">
        <path d="M14 5C10.13 5 7 8.13 7 12v6l-2 2h18l-2-2v-6c0-3.87-3.13-7-7-7z" stroke="white" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M11.5 20.5a2.5 2.5 0 005 0" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="20" cy="8" r="3.5" fill="#EF4444" stroke="white" strokeWidth="1.5" />
      </svg>
    </FeatureBox>
  )
}
