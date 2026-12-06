import Skeleton from './Skeleton'

/**
 * SkeletonIncidentCard — matches the incident row layout used in
 * AllReports, AdminDashboard recent list, and Dashboard alerts.
 */
export default function SkeletonIncidentCard({ className = '' }) {
  return (
    <div
      className={`flex flex-col md:flex-row md:items-center md:justify-between px-4 md:px-5 py-4 gap-2 ${className}`}
      aria-hidden="true"
    >
      <div className="flex items-center gap-2 md:gap-3 flex-1">
        {/* incident type icon */}
        <Skeleton className="w-8 h-8 rounded-lg flex-shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Skeleton className="h-3.5 w-28 rounded" />
            <Skeleton className="h-3.5 w-24 rounded" />
          </div>
          <Skeleton className="h-3 w-3/4 rounded" />
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 flex-shrink-0">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="h-3 w-16 rounded" />
      </div>
    </div>
  )
}
