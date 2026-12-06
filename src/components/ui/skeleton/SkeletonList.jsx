import SkeletonListItem from './SkeletonListItem'

/**
 * SkeletonList — a stack of list-item placeholders.
 *
 * @param {number}  items       How many skeleton items to show
 * @param {boolean} showAvatar  Forwarded to each SkeletonListItem
 * @param {boolean} showBadge   Forwarded to each SkeletonListItem
 */
export default function SkeletonList({ items = 5, showAvatar = true, showBadge = true }) {
  return (
    <div
      className="bg-white rounded-xl shadow-sm overflow-hidden divide-y divide-gray-100"
      aria-busy="true"
      aria-label="Loading list"
    >
      {Array.from({ length: items }).map((_, i) => (
        <SkeletonListItem key={i} showAvatar={showAvatar} showBadge={showBadge} />
      ))}
    </div>
  )
}
