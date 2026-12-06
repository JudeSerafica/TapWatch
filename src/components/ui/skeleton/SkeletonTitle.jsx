import Skeleton from './Skeleton'

/**
 * SkeletonTitle — a taller block for heading-level placeholder text.
 */
export default function SkeletonTitle({ className = '' }) {
  return (
    <Skeleton className={`h-6 rounded-lg ${className}`} aria-hidden="true" />
  )
}
