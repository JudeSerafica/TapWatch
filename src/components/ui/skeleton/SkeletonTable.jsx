import Skeleton from './Skeleton'
import SkeletonTableRow from './SkeletonTableRow'

/**
 * SkeletonTable — full table placeholder with header + body rows.
 *
 * @param {number} rows   Body rows to show  (default 6)
 * @param {number} cols   Columns per row    (default 6)
 * @param {string[]} headers  Column header labels (optional, used for widths)
 */
export default function SkeletonTable({ rows = 6, cols = 6, headers }) {
  const colCount = headers ? headers.length : cols
  return (
    <div
      className="bg-white rounded-xl shadow-sm overflow-hidden border border-gray-100"
      aria-busy="true"
      aria-label="Loading table"
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/70">
            {Array.from({ length: colCount }).map((_, i) => (
              <th key={i} className="px-4 py-3 text-left">
                <Skeleton className="h-3 rounded w-16" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {Array.from({ length: rows }).map((_, i) => (
            <SkeletonTableRow key={i} cols={colCount} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
