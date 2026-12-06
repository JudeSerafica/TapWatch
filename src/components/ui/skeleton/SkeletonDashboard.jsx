import Skeleton from './Skeleton'
import SkeletonStatCard from './SkeletonStatCard'
import SkeletonIncidentCard from './SkeletonIncidentCard'

/**
 * SkeletonDashboard — composite skeleton that mirrors the AdminDashboard layout:
 *   • 4-stat grid (2 cols mobile, 4 cols desktop)
 *   • Recent incidents list (2/3 width desktop) + side panels (1/3 width)
 */
export default function SkeletonDashboard() {
  return (
    <main
      className="p-4 md:p-6 space-y-4 md:space-y-6"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      {/* Page title row */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-48 rounded-lg" />
          <Skeleton className="h-5 w-20 rounded-md" />
        </div>
        <Skeleton className="h-3.5 w-32 rounded" />
      </div>

      {/* Pending alert bar */}
      <Skeleton className="h-12 w-full rounded-lg" />

      {/* 4 stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkeletonStatCard key={i} layout="row" />
        ))}
      </div>

      {/* 3-col section: recent incidents list + side panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Recent Incidents panel */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm overflow-hidden">
          {/* Panel header */}
          <div className="flex items-center justify-between px-4 md:px-5 py-4 border-b border-gray-100">
            <Skeleton className="h-4 w-36 rounded" />
            <Skeleton className="h-4 w-16 rounded" />
          </div>
          {/* Incident rows */}
          <div className="divide-y divide-gray-100">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonIncidentCard key={i} />
            ))}
          </div>
        </div>

        {/* Right sidebar panels */}
        <div className="space-y-4 md:space-y-6">
          {/* By Type panel */}
          <div className="bg-white rounded-xl shadow-sm p-4 md:p-5 space-y-3">
            <Skeleton className="h-4 w-20 rounded" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skeleton className="w-4 h-4 rounded-sm" />
                  <Skeleton className="h-3.5 w-20 rounded" />
                </div>
                <Skeleton className="h-3.5 w-6 rounded" />
              </div>
            ))}
            {/* Progress bars */}
            <div className="mt-2 space-y-1.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton
                  key={i}
                  className="h-1.5 rounded-full"
                  style={{ width: `${40 + i * 12}%` }}
                />
              ))}
            </div>
          </div>

          {/* Hotspots panel */}
          <div className="bg-white rounded-xl shadow-sm p-4 md:p-5 space-y-3">
            <Skeleton className="h-4 w-24 rounded" />
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skeleton className="w-4 h-3.5 rounded" />
                  <Skeleton className="h-3.5 w-28 rounded" />
                </div>
                <Skeleton className="h-3.5 w-16 rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
