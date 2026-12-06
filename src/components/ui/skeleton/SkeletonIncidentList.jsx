import SkeletonIncidentCard from './SkeletonIncidentCard'

/**
 * SkeletonIncidentList — a list of incident-card placeholders inside a white card.
 *
 * @param {number} items  Number of skeleton cards to render
 */
export default function SkeletonIncidentList({ items = 5 }) {
  return (
    <div
      className="bg-white rounded-xl shadow-sm divide-y divide-gray-100"
      aria-busy="true"
      aria-label="Loading incidents"
    >
      {Array.from({ length: items }).map((_, i) => (
        <SkeletonIncidentCard key={i} />
      ))}
    </div>
  )
}
