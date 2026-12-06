import Skeleton from './Skeleton'

/**
 * SkeletonStatCard — mirrors the `bg-white rounded-xl shadow-sm p-3 md:p-5`
 * stat cards used on both the Admin and Resident dashboards.
 *
 * @param {'row'|'center'} layout  'row' = icon left + text right (admin),
 *                                 'center' = number on top + label below (analytics)
 */
export default function SkeletonStatCard({ layout = 'row', className = '' }) {
  if (layout === 'center') {
    return (
      <div
        className={`bg-white rounded-xl shadow-sm p-4 md:p-5 text-center ${className}`}
        aria-busy="true"
        aria-label="Loading statistic"
      >
        <Skeleton className="h-8 w-16 mx-auto mb-2 rounded-lg" />
        <Skeleton className="h-3 w-20 mx-auto rounded" />
      </div>
    )
  }

  return (
    <div
      className={`bg-white rounded-xl shadow-sm p-3 md:p-5 flex flex-col md:flex-row md:items-center gap-3 ${className}`}
      aria-busy="true"
      aria-label="Loading statistic"
    >
      {/* icon box */}
      <Skeleton className="w-10 h-10 rounded-lg flex-shrink-0" />
      <div className="space-y-2">
        <Skeleton className="h-6 w-12 rounded" />
        <Skeleton className="h-3 w-20 rounded" />
      </div>
    </div>
  )
}
