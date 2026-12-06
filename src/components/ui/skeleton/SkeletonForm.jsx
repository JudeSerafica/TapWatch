import Skeleton from './Skeleton'
import SkeletonButton from './SkeletonButton'

/**
 * SkeletonForm — a generic multi-field form placeholder.
 *
 * @param {number}  fields  Number of label+input pairs to show
 * @param {boolean} showButton  Whether to render a submit-button skeleton
 */
export default function SkeletonForm({ fields = 4, showButton = true, className = '' }) {
  return (
    <div
      className={`space-y-4 ${className}`}
      aria-busy="true"
      aria-label="Loading form"
    >
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-3 w-24 rounded" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ))}
      {showButton && <SkeletonButton className="w-full mt-2" />}
    </div>
  )
}
