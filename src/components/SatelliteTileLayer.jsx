import { TileLayer } from 'react-leaflet'
import { MAP_MAX_ZOOM, TILE_NATIVE_MAX_ZOOM, MAPBOX_NATIVE_MAX_ZOOM } from '../lib/mapZoom'

/**
 * Satellite imagery used by every map in Tap-Watch.
 *
 * Primary: Mapbox Satellite (needs VITE_MAPBOX_TOKEN). Sharper than Esri
 * over Olongapo and has real detail one zoom level deeper.
 * Fallback: Esri World Imagery (free, no key) when no token is set.
 *
 * Mapbox tiles are requested as 512px "@2x" images with zoomOffset -1, so
 * each tile covers the same area as four 256px tiles: crisper imagery and
 * fewer requests against the free monthly quota.
 */
const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || ''

export default function SatelliteTileLayer() {
  if (MAPBOX_TOKEN) {
    return (
      <TileLayer
        key="mapbox-satellite"
        url={`https://api.mapbox.com/v4/mapbox.satellite/{z}/{x}/{y}@2x.jpg90?access_token=${MAPBOX_TOKEN}`}
        attribution='&copy; <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noreferrer">Mapbox</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> &copy; Maxar'
        tileSize={512}
        zoomOffset={-1}
        maxNativeZoom={MAPBOX_NATIVE_MAX_ZOOM}
        maxZoom={MAP_MAX_ZOOM}
      />
    )
  }

  return (
    <TileLayer
      key="esri-satellite"
      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
      attribution="Tiles &copy; Esri"
      maxNativeZoom={TILE_NATIVE_MAX_ZOOM}
      maxZoom={MAP_MAX_ZOOM}
    />
  )
}
