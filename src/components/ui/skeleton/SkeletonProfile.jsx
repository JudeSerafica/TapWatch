import Skeleton from './Skeleton'
import SkeletonAvatar from './SkeletonAvatar'

/**
 * SkeletonProfile — placeholder for a profile header card.
 * Mirrors the gradient banner on the resident Profile page
 * and the official cards on the Barangay Officials page.
 *
 * @param {boolean} compact  Smaller layout (for official/kagawad cards)
 */
export default function SkeletonProfile({ compact = false, className = '' }) {
  if (compact) {
    return (
      <div
        className={`flex items-center gap-3 p-4 bg-white rounded-xl shadow-sm ${className}`}
        aria-busy="true"
        aria-label="Loading profile"
      >
        <SkeletonAvatar size="w-12 h-12" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-32 rounded" />
          <Skeleton className="h-3 w-24 rounded" />
        </div>
        <Skeleton className="h-8 w-16 rounded-lg flex-shrink-0" />
      </div>
    )
  }

  return (
    <div
      className={`rounded-2xl overflow-hidden shadow-md bg-blue-700 p-5 md:p-6 lg:p-8 ${className}`}
      aria-busy="true"
      aria-label="Loading profile"
    >
      <div className="flex items-center gap-4 md:gap-5">
        {/* Avatar */}
        <SkeletonAvatar size="w-20 h-20 md:w-24 md:h-24" className="border-4 border-white/20 bg-blue-500/40" />

        {/* Name + role */}
        <div className="flex-1 space-y-3">
          <Skeleton className="h-5 w-40 rounded bg-white/20" />
          <div className="flex gap-2">
            <Skeleton className="h-5 w-20 rounded-full bg-white/20" />
            <Skeleton className="h-5 w-16 rounded-full bg-white/20" />
          </div>
          <Skeleton className="h-3 w-48 rounded bg-white/20" />
        </div>
      </div>
    </div>
  )
}
