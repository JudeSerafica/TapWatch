/**
 * Shared zoom limits for every Leaflet map in Tap-Watch.
 *
 * OpenStreetMap and Esri World Imagery serve real tiles up to zoom 19.
 * Past that, Leaflet "over-zooms": it keeps scaling the zoom-19 tiles up,
 * so users can zoom in further to see exactly where a pin sits
 * (the map gets a little softer, but the pin stays sharp).
 */

/** Highest zoom the tile servers actually provide. */
export const TILE_NATIVE_MAX_ZOOM = 19

/**
 * Highest zoom users can reach with the + button / scroll / pinch.
 * Each level past 19 doubles the scale of the zoom-19 tiles
 * (20 = 2×, 21 = 4×, 22 = 8×), so the map blurs more the deeper you go.
 */
export const MAP_MAX_ZOOM = 22

/** Zoom used when the map flies to a single incident or SOS location. */
export const INCIDENT_FOCUS_ZOOM = 19
