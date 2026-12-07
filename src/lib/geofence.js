import { eastTapinacGeoJSON } from '../data/EastTapinac'

/**
 * East Tapinac boundary as one closed ring of [lng, lat] points.
 *
 * The GeoJSON stores the boundary as consecutive LineString segments that,
 * joined end to end, trace the barangay outline. Polygon features are also
 * accepted (outer ring only).
 */
export function buildBoundaryRing(geoJSON = eastTapinacGeoJSON) {
  const ring = []
  for (const feature of geoJSON?.features || []) {
    const geom = feature?.geometry
    if (!geom?.coordinates) continue
    if (geom.type === 'LineString') ring.push(...geom.coordinates)
    else if (geom.type === 'Polygon') ring.push(...geom.coordinates[0])
  }
  return ring
}

export const EAST_TAPINAC_RING = buildBoundaryRing()

/**
 * Ray-casting point-in-polygon test.
 * @param {number} lat
 * @param {number} lng
 * @param {Array<[number, number]>} ring  [lng, lat] points
 */
export function isPointInRing(lat, lng, ring = EAST_TAPINAC_RING) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || ring.length < 3) return false
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    const crosses = (yi > lat) !== (yj > lat) &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi
    if (crosses) inside = !inside
  }
  return inside
}

/** True when the coordinate lies inside Barangay East Tapinac. */
export function isInsideEastTapinac(lat, lng) {
  return isPointInRing(Number(lat), Number(lng), EAST_TAPINAC_RING)
}
