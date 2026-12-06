import Skeleton from './Skeleton'

/**
 * SkeletonText — one or more text-line placeholders.
 *
 * @param {number}  lines     Number of lines to render (default 1)
 * @param {string}  className Additional classes for each line
 * @param {string}  lastWidth Width of the last (shorter) line   (default '75%')
 */
export default function SkeletonText({ lines = 1, className = '', lastWidth = '75%' }) {
  return (
    <div className="space-y-2" aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={`h-3.5 ${className}`}
          style={i === lines - 1 && lines > 1 ? { width: lastWidth } : undefined}
        />
      ))}
    </div>
  )
}
