import Skeleton from './Skeleton'

/**
 * SkeletonTableRow — a single placeholder row for a data table.
 *
 * @param {number} cols  Number of columns to render
 */
export default function SkeletonTableRow({ cols = 5 }) {
  return (
    <tr aria-hidden="true">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <Skeleton
            className={`h-3.5 rounded ${i === 0 ? 'w-8 rounded-full' : ''}`}
            style={i === 0 ? undefined : { width: `${60 + Math.random() * 30}%` }}
          />
        </td>
      ))}
    </tr>
  )
}
