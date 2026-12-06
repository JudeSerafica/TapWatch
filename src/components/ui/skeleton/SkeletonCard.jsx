import Skeleton from './Skeleton'
import SkeletonText from './SkeletonText'
import SkeletonTitle from './SkeletonTitle'

/**
 * SkeletonCard — generic white card placeholder.
 *
 * @param {boolean} showHeader  Whether to show a taller header placeholder
 * @param {number}  lines       Body text lines to render
 * @param {string}  className   Extra classes on the outer card div
 */
export default function SkeletonCard({
  showHeader = false,
  lines = 2,
  className = '',
}) {
  return (
    <div
      className={`bg-white rounded-xl shadow-sm p-4 space-y-3 ${className}`}
      aria-busy="true"
      aria-label="Loading content"
    >
      {showHeader && <SkeletonTitle className="w-2/3" />}
      <SkeletonText lines={lines} />
    </div>
  )
}
