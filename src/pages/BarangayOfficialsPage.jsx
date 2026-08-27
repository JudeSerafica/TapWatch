import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { User, Phone } from 'lucide-react'

/* ─────────────────────────────────────────────────────────────────────
   Resident-facing Emergency Hotline / Barangay Officials page
   Matches the "Emergency Hotline" mobile design reference:
   - Blue header with back arrow
   - Two tabs: National | Officials
   - National: list rows with icon, name, number, and phone call button
   - Officials: list rows with avatar, name, position, and phone call button
   ───────────────────────────────────────────────────────────────────── */

const NATIONAL = [
  {
    id: 1,
    name: '911',
    description: 'National Emergency',
    number: '911',
    icon: '🚨',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
  },
  {
    id: 2,
    name: 'PNP 117',
    description: 'Philippine National Police',
    number: '117',
    icon: '👮',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-700',
  },
  {
    id: 3,
    name: 'BFP 160',
    description: 'Bureau of Fire Protection',
    number: '160',
    icon: '🚒',
    iconBg: 'bg-orange-100',
    iconColor: 'text-orange-600',
  },
  {
    id: 4,
    name: 'Red Cross 143',
    description: 'Philippine Red Cross',
    number: '143',
    icon: '🏥',
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
  },
  {
    id: 5,
    name: 'NDRRMC',
    description: 'National Disaster',
    number: '(02) 8911-1406',
    icon: '🆘',
    iconBg: 'bg-yellow-100',
    iconColor: 'text-yellow-700',
  },
  {
    id: 6,
    name: 'Coast Guard',
    description: 'Philippine Coast Guard',
    number: '(02) 8527-8481',
    icon: '⚓',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
]

export default function BarangayOfficialsPage() {
  const navigate  = useNavigate()
  const [tab, setTab]                 = useState('national')   // 'national' | 'officials'
  const [officials, setOfficials]     = useState([])
  const [loading, setLoading]         = useState(false)
  const [fetched, setFetched]         = useState(false)

  /* fetch officials once when user switches to Officials tab */
  useEffect(() => {
    if (tab === 'officials' && !fetched) {
      setLoading(true)
      supabase
        .from('emergency_contacts')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .then(({ data, error }) => {
          if (!error) setOfficials(data || [])
          setLoading(false)
          setFetched(true)
        })
    }
  }, [tab, fetched])

  return (
    <div className="flex flex-col min-h-screen bg-white">

      {/* ── Blue header ── */}
      <div className="bg-blue-600 pt-12 pb-4 px-5 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white active:bg-white/20 transition"
            aria-label="Go back"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
              <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
            </svg>
          </button>
          <h1 className="text-white font-bold text-lg">Emergency Hotline</h1>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="bg-white border-b border-gray-100 px-5 flex gap-0 flex-shrink-0">
        <button
          onClick={() => setTab('national')}
          className={`flex-1 py-3.5 text-sm font-semibold transition-all ${
            tab === 'national'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-400'
          }`}
        >
          National
        </button>
        <button
          onClick={() => setTab('officials')}
          className={`flex-1 py-3.5 text-sm font-semibold transition-all ${
            tab === 'officials'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-gray-400'
          }`}
        >
          Officials
        </button>
      </div>

      {/* ── Content ── */}
      <div className="flex-1 overflow-y-auto pb-8">

        {/* National tab */}
        {tab === 'national' && (
          <ul className="divide-y divide-gray-100">
            {NATIONAL.map((item) => (
              <li key={item.id} className="flex items-center gap-4 px-5 py-4">
                {/* Icon */}
                <div className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${item.iconBg}`}>
                  <span className="text-xl leading-none">{item.icon}</span>
                </div>

                {/* Text */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-900 leading-snug">{item.name}</p>
                  <p className="text-xs text-gray-400 mt-0.5">{item.description}</p>
                </div>

                {/* Call button */}
                <a
                  href={`tel:${item.number}`}
                  className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0 active:bg-green-100 transition"
                  aria-label={`Call ${item.name}`}
                >
                  <Phone size={16} className="text-gray-600" />
                </a>
              </li>
            ))}
          </ul>
        )}

        {/* Officials tab */}
        {tab === 'officials' && (
          <>
            {loading ? (
              /* skeleton */
              <ul className="divide-y divide-gray-100">
                {Array.from({ length: 5 }).map((_, i) => (
                  <li key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                    <div className="w-11 h-11 rounded-full bg-gray-200 flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 bg-gray-200 rounded w-2/3" />
                      <div className="h-3 bg-gray-100 rounded w-1/2" />
                    </div>
                    <div className="w-9 h-9 rounded-full bg-gray-100 flex-shrink-0" />
                  </li>
                ))}
              </ul>
            ) : officials.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 px-8 text-center">
                <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                  <User size={28} className="text-gray-300" />
                </div>
                <p className="text-sm font-semibold text-gray-500">No officials available</p>
                <p className="text-xs text-gray-400 mt-1">Please check back later.</p>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {officials.map((official) => (
                  <li key={official.id} className="flex items-center gap-4 px-5 py-4">
                    {/* Avatar */}
                    <div className="w-11 h-11 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0 overflow-hidden border border-blue-200">
                      {official.photo_url ? (
                        <img
                          src={official.photo_url}
                          alt={official.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User size={20} className="text-blue-500" />
                      )}
                    </div>

                    {/* Text */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 leading-snug truncate">
                        {official.name}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5 truncate">
                        {official.position}
                      </p>
                    </div>

                    {/* Call button */}
                    {official.phone ? (
                      <a
                        href={`tel:${official.phone}`}
                        className="w-9 h-9 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0 active:bg-green-200 transition"
                        aria-label={`Call ${official.name}`}
                      >
                        <Phone size={16} className="text-green-600" />
                      </a>
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
                        <Phone size={16} className="text-gray-300" />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}
