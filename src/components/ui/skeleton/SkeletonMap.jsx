import Skeleton from './Skeleton'

/**
 * SkeletonMap — placeholder that preserves the map's dimensions while
 * Leaflet initialises and incident markers are fetched.
 *
 * Mirrors the rounded-xl border-radius and full-height behaviour of the
 * MapContainer used across AdminMap, IncidentMap, and in-modal maps.
 *
 * @param {string}  className   Extra classes (use to set height, e.g. 'h-96')
 * @param {boolean} showLabel   Whether to display a "Loading map…" label
 */
export default function SkeletonMap({ className = 'h-96 md:h-[520px]', showLabel = true }) {
  return (
    <div
      className={`relative rounded-xl overflow-hidden bg-blue-50 animate-pulse ${className}`}
      aria-busy="true"
      aria-label="Loading map"
    >
      {/* Subtle grid lines to suggest a map */}
      <div className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(rgba(147,197,253,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(147,197,253,0.4) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      {/* Fake boundary blob */}
      <div className="absolute inset-8 rounded-2xl border-2 border-blue-200/60 opacity-50" />

      {/* Centre label */}
      {showLabel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-8 h-8 rounded-full border-2 border-blue-300 border-t-blue-500 animate-spin" />
          <span className="text-xs text-blue-400 font-medium">Loading map…</span>
        </div>
      )}
    </div>
  )
}
