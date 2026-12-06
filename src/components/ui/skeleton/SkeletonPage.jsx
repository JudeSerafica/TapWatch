import Skeleton from './Skeleton'
import SkeletonStatCard from './SkeletonStatCard'
import SkeletonList from './SkeletonList'

/**
 * SkeletonPage — generic page-level skeleton for admin list/detail pages.
 * Renders a title row + optional stat row + a content list/table placeholder.
 *
 * @param {boolean} showStats   Whether to show a 2×4 stat card grid
 * @param {number}  listItems   Number of list-item skeletons in the body
 */
export default function SkeletonPage({ showStats = false, listItems = 6, className = '' }) {
  return (
    <main
      className={`p-4 md:p-6 space-y-4 md:space-y-5 ${className}`}
      aria-busy="true"
      aria-label="Loading page"
    >
      {/* Header row */}
      <div className="flex items-center gap-2">
        <Skeleton className="h-7 w-48 rounded-lg" />
        <Skeleton className="h-6 w-20 rounded-lg" />
      </div>

      {/* Optional stats grid */}
      {showStats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonStatCard key={i} layout="row" />
          ))}
        </div>
      )}

      {/* Toolbar placeholder (search + filters) */}
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-10 flex-1 min-w-[160px] rounded-xl" />
        <Skeleton className="h-10 w-28 rounded-xl" />
        <Skeleton className="h-10 w-28 rounded-xl" />
      </div>

      {/* Content list */}
      <SkeletonList items={listItems} />
    </main>
  )
}
