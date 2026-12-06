import Skeleton from './Skeleton'

/**
 * SkeletonAvatar — circular avatar placeholder.
 *
 * @param {string}  size  Tailwind size class pair, e.g. 'w-10 h-10'
 */
export default function SkeletonAvatar({ size = 'w-10 h-10', className = '' }) {
  return (
    <Skeleton
      className={`rounded-full flex-shrink-0 ${size} ${className}`}
      aria-hidden="true"
    />
  )
}
