import Skeleton from './Skeleton'
import SkeletonAvatar from './SkeletonAvatar'

/**
 * SkeletonListItem — one row in a vertically-stacked list.
 *
 * @param {boolean} showAvatar  Whether to render an avatar placeholder on the left
 * @param {boolean} showBadge   Whether to render a small badge placeholder on the right
 */
export default function SkeletonListItem({ showAvatar = true, showBadge = true }) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-3.5"
      aria-hidden="true"
    >
      {showAvatar && <SkeletonAvatar size="w-9 h-9" />}
      <div className="flex-1 space-y-2 min-w-0">
        <Skeleton className="h-3.5 rounded w-3/5" />
        <Skeleton className="h-3 rounded w-4/5" />
      </div>
      {showBadge && <Skeleton className="h-5 w-16 rounded-full flex-shrink-0" />}
    </div>
  )
}
