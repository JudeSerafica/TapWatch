/**
 * Skeleton — base animated placeholder element.
 *
 * Usage:
 *   <Skeleton className="h-4 w-32" />
 *   <Skeleton className="h-10 w-10 rounded-full" />
 */
export default function Skeleton({ className = '', style, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-gray-200 rounded-lg ${className}`}
      style={style}
      {...props}
    />
  )
}
