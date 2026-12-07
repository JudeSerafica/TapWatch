import { Circle } from 'react-leaflet'

/**
 * Red "zone" drawn around an incident's pin, so it is easy to see which
 * area the report covers. The radius is in real-world meters, so the zone
 * grows and shrinks with the map zoom like the streets around it.
 * The pulse animation lives in index.css (.incident-zone--pulse).
 */
export const INCIDENT_ZONE_RADIUS_M = 20

export default function IncidentZone({ latitude, longitude, radius = INCIDENT_ZONE_RADIUS_M }) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null

  return (
    <>
      {/* Solid zone: the area the incident covers */}
      <Circle
        center={[lat, lng]}
        radius={radius}
        interactive={false}
        pathOptions={{
          color: '#dc2626',
          weight: 2,
          dashArray: '6 4',
          fillColor: '#ef4444',
          fillOpacity: 0.18,
        }}
      />
      {/* Pulsing ring on top to draw the eye */}
      <Circle
        center={[lat, lng]}
        radius={radius}
        interactive={false}
        pathOptions={{
          color: '#ef4444',
          weight: 3,
          fill: false,
          className: 'incident-zone--pulse',
        }}
      />
    </>
  )
}
