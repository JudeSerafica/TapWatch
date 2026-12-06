import Skeleton from './Skeleton'

/**
 * SkeletonButton — placeholder for a single action button.
 */
export default function SkeletonButton({ className = '' }) {
  return (
    <Skeleton
      className={`h-10 rounded-xl ${className}`}
      aria-hidden="true"
    />
  )
}
