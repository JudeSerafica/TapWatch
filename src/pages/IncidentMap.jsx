import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  Marker,
  Popup,
  useMap
} from 'react-leaflet'
import { TILE_NATIVE_MAX_ZOOM, MAP_MAX_ZOOM, INCIDENT_FOCUS_ZOOM } from '../lib/mapZoom'
import SatelliteTileLayer from '../components/SatelliteTileLayer'
import IncidentZone from '../components/IncidentZone'
import { ChevronDown } from 'lucide-react'
import L from 'leaflet'
import { useTranslation } from '../lib/i18n'

import ResidentSidebar from '../components/ResidentSidebar'
import AdminSidebar from '../components/AdminSidebar'
import AdminNavTabs from '../components/AdminNavTabs'
import MobileBottomNav from '../components/MobileBottomNav'
import TopBar from '../components/TopBar'
import ResidentMobileHeader from '../components/ResidentMobileHeader'
import SOSPanicModal from '../components/SOSPanicModal'
import { useAuth } from '../context/useAuth'
import { useSidebar } from '../context/SidebarContext'
import { eastTapinacGeoJSON } from '../data/EastTapinac'
import { getIncidents, subscribeToIncidents } from '../lib/database'
import IncidentIcon from '../components/IncidentIcon'
import { supabase } from '../lib/supabase'
import { useIncidents } from '../hooks/useIncidents'

const typeColors = {
  crime: '#9333ea',
  accident: '#f97316',
  fire: '#ef4444',
  flood: '#3b82f6',
  disturbance: '#eab308',
}

const pinSvg = (color, width, height) => `
  <svg width="${width}" height="${height}" viewBox="0 0 24 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C7.58 0 4 3.58 4 8C4 14 12 24 12 24C12 24 20 14 20 8C20 3.58 16.42 0 12 0Z" fill="${color}" stroke="white" stroke-width="1.5"/>
    <circle cx="12" cy="8" r="3" fill="white"/>
  </svg>`

// Icons are cached per type: a new icon object on every render would make
// Leaflet rebuild the marker and restart the focused pin's animation.
const iconCache = new Map()
const cachedIcon = (key, build) => {
  if (!iconCache.has(key)) iconCache.set(key, build())
  return iconCache.get(key)
}

function createIcon(type) {
  return cachedIcon(`pin:${type}`, () => buildIcon(type))
}

function createFocusedIcon(type) {
  return cachedIcon(`focus:${type}`, () => buildFocusedIcon(type))
}

function buildIcon(type) {
  const color = typeColors[type] || '#6b7280'
  const width = 28
  const height = 35

  return L.divIcon({
    className: 'custom-marker',
    html: `<div style="width:${width}px;height:${height}px;display:flex;align-items:center;justify-content:center;">${pinSvg(color, width, height)}</div>`,
    iconSize: [width, height],
    // Anchor at the pin's tip (2/3 down the SVG), not the empty space below it
    iconAnchor: [width / 2, Math.round(height * (24 / 36))],
    popupAnchor: [0, -Math.round(height * (24 / 36))],
  })
}

// Bigger pin for the incident opened via "View on Map": drops in, bobs,
// and ripples rings from the exact spot (styles: .focus-pin in index.css).
// The SVG tip sits at 2/3 of its height, so the icon is anchored there.
function buildFocusedIcon(type) {
  const color = typeColors[type] || '#6b7280'
  const width = 44
  const height = 66
  const tipY = Math.round(height * (24 / 36))

  return L.divIcon({
    className: 'custom-marker',
    html: `
      <div class="focus-pin" style="--pin-color:${color};height:${tipY}px;">
        <span class="focus-pin__ripple"></span>
        <span class="focus-pin__ripple focus-pin__ripple--late"></span>
        <div class="focus-pin__marker">${pinSvg(color, width, height)}</div>
      </div>`,
    iconSize: [width, tipY],
    iconAnchor: [width / 2, tipY],
    popupAnchor: [0, -tipY],
  })
}

function MapBoundsHandler() {
  const map = useMap()
  const geoJsonRef = useRef(null)

  useEffect(() => {
    if (!map || !geoJsonRef.current) return

    const layer = geoJsonRef.current

    let bounds = null

    if (layer.getLayers) {
      layer.getLayers().forEach((geoLayer) => {
        const layerBounds = geoLayer.getBounds()

        if (bounds) {
          bounds.extend(layerBounds)
        } else {
          bounds = layerBounds
        }
      })
    }

    if (bounds && bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [20, 20],
        maxZoom: 18,
      })

      const currentZoom = map.getZoom()
      map.setMinZoom(currentZoom)
    }
  }, [map])

  return (
    <GeoJSON
      ref={geoJsonRef}
      data={eastTapinacGeoJSON}
      style={{
        color: '#1d4ed8',
        weight: 5,
        opacity: 0.7,
        fillColor: '#3b82f6',
        fillOpacity: 0.08,
      }}
    />
  )
}

// Flies to the incident opened via "View on Map", then opens its popup
function FocusOnIncident({ incident, markerRef }) {
  const map = useMap()

  // Depend on id + coordinates, not the object: realtime refetches create a
  // new object for the same incident, which must not re-trigger the fly-to.
  const id = incident?.id
  const lat = incident?.latitude
  const lng = incident?.longitude

  useEffect(() => {
    if (!id || !lat || !lng) return

    const openPopup = () => markerRef.current?.openPopup()
    map.once('moveend', openPopup)
    map.flyTo([lat, lng], INCIDENT_FOCUS_ZOOM, {
      duration: 1.5,
    })

    return () => {
      map.off('moveend', openPopup)
    }
  }, [id, lat, lng, map, markerRef])

  return null
}

export default function IncidentMap() {
  const { isAdmin, profile } = useAuth()
  const { t } = useTranslation()
  const { isCollapsed } = useSidebar()
  const [searchParams] = useSearchParams()
  const focusIncidentId = searchParams.get('incident')

  // ── TanStack Query: cached incidents, realtime-patched by useIncidents ────
  const { data: incidents = [], isLoading: loading } = useIncidents()
  const [typeFilter, setTypeFilter] = useState('All Types')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const focusedMarkerRef = useRef(null)
  const [sosModalOpen, setSOSModalOpen] = useState(false)
  const [isSatellite, setIsSatellite] = useState(false)

  // Incident to focus comes straight from ?incident=<id>, so it follows the URL
  // (e.g. opening a second notification while already on the map)
  const focusedIncident = focusIncidentId
    ? incidents.find((i) => i.id === focusIncidentId) || null
    : null

  const filtered = incidents.filter((i) => {
    if (
      typeFilter !== 'All Types' &&
      i.type !== typeFilter.toLowerCase()
    )
      return false

    if (
      statusFilter !== 'All Status' &&
      i.status !== statusFilter.toLowerCase()
    )
      return false

    return true
  })

  const Sidebar = isAdmin ? AdminSidebar : ResidentSidebar

  if (loading) {
    return (
      <div className="flex min-h-screen bg-gray-50">
        <Sidebar />

        <div className={`
          flex-1 pb-16 md:pb-0 transition-all duration-300
          ${isCollapsed ? 'md:ml-16' : 'md:ml-64'}
        `}>
          <ResidentMobileHeader subtitle="View live incidents around East Tapinac." />
          <TopBar title="Incident Map" hideMobile />

          <div className="p-4 md:p-6 flex items-center justify-center">
            <div className="text-gray-500">Loading map...</div>
          </div>
        </div>
        <MobileBottomNav />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />

      <div className={`
        flex-1 pb-16 md:pb-0 transition-all duration-300
        ${isCollapsed ? 'md:ml-16' : 'md:ml-64'}
      `}>
        <ResidentMobileHeader subtitle="View live incidents around East Tapinac." />
        <TopBar 
          title={t('incidentMap')}
          hideMobile
          showNotifications={true}
          onNotificationClick={() => {
            // Handle notification click
            console.log('Notification clicked')
          }}
        >
        </TopBar>

        {isAdmin && <AdminNavTabs />}

        <main className="p-4 md:p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>

              <div className="hidden md:flex items-center gap-3 mt-2">
                {Object.entries(typeColors).map(([type, color]) => (
                  <div
                    key={type}
                    className="flex items-center gap-1.5"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ background: color }}
                    />

                    <span className="text-xs text-gray-600 capitalize">
                      {type}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 md:gap-3">
              {/* TYPE FILTER */}
              <div className="relative flex-1 md:flex-none">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="w-full md:w-auto appearance-none pl-3 pr-8 py-2 bg-white border rounded-lg text-xs md:text-sm text-gray-700 focus:outline-none"
                >
                  <option>All Types</option>
                  <option>Crime</option>
                  <option>Accident</option>
                  <option>Fire</option>
                  <option>Flood</option>
                  <option>Disturbance</option>
                </select>

                <ChevronDown
                  size={14}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
              </div>

              {/* STATUS FILTER */}
              <div className="relative flex-1 md:flex-none">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full md:w-auto appearance-none pl-3 pr-8 py-2 bg-white border rounded-lg text-xs md:text-sm text-gray-700 focus:outline-none"
                >
                  <option>All Status</option>
                  <option>Pending</option>
                  <option>Responding</option>
                  <option>Resolved</option>
                </select>

                <ChevronDown
                  size={14}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                />
              </div>
            </div>
          </div>

          {/* MAP */}
          <div className="bg-white rounded-xl border overflow-hidden h-100 md:h-[635px]">
            <div className="relative h-full">
            <MapContainer
              center={[14.835, 120.283]}
              zoom={15}
              minZoom={15} /* ✅ bawal zoom out */
              scrollWheelZoom={true}
              className="h-full w-full"
              style={{ zIndex: 1 }}
            >
              {isSatellite ? (
                <SatelliteTileLayer />
              ) : (
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxNativeZoom={TILE_NATIVE_MAX_ZOOM} maxZoom={MAP_MAX_ZOOM} />
              )}

              {/* ✅ FIXED MAP BOUNDS */}
              <MapBoundsHandler />

              {/* Fly to + highlight the incident from "View on Map" */}
              {/* Red zone: area covered by this incident */}
              {focusedIncident && (<IncidentZone latitude={focusedIncident.latitude} longitude={focusedIncident.longitude} />)}
              <FocusOnIncident incident={focusedIncident} markerRef={focusedMarkerRef} />

              {/* INCIDENT MARKERS */}
              {filtered.map((i) => {
                if (!i.latitude || !i.longitude) return null
                const isFocused = i.id === focusedIncident?.id

                return (
                  <Marker
                    key={i.id}
                    ref={isFocused ? focusedMarkerRef : undefined}
                    position={[i.latitude, i.longitude]}
                    icon={isFocused ? createFocusedIcon(i.type) : createIcon(i.type)}
                    zIndexOffset={isFocused ? 1000 : 0}
                  >
                    <Popup>
                      <div className="space-y-1 min-w-[180px]">
                        <div className="flex items-center gap-2">
                          <IncidentIcon
                            type={i.type}
                            size={14}
                          />

                          <span className="font-semibold text-sm capitalize">
                            {i.type}
                          </span>
                        </div>

                        <p className="text-xs text-gray-600">
                          {i.description}
                        </p>

                        <p className="text-xs text-gray-500">
                          {i.location}
                        </p>

                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-medium capitalize ${
                            i.status === 'pending'
                              ? 'bg-amber-100 text-amber-700'
                              : i.status === 'responding'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {i.status}
                        </span>
                      </div>
                    </Popup>
                  </Marker>
                )
              })}
            </MapContainer>

            {/* Satellite/Street Toggle */}
            <div style={{
              position: 'absolute', top: 10, right: 10, zIndex: 1000,
              display: 'flex', borderRadius: 8, overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.3)'
            }}>
              <button
                onClick={() => setIsSatellite(false)}
                style={{
                  padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  border: 'none', transition: 'all 0.2s',
                  background: !isSatellite ? '#2563eb' : 'rgba(255,255,255,0.9)',
                  color: !isSatellite ? '#fff' : '#374151',
                }}
              >Street</button>
              <button
                onClick={() => setIsSatellite(true)}
                style={{
                  padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  border: 'none', transition: 'all 0.2s',
                  background: isSatellite ? '#2563eb' : 'rgba(255,255,255,0.9)',
                  color: isSatellite ? '#fff' : '#374151',
                }}
              >Satellite</button>
            </div>
            </div>
          </div>

          <p className="text-center text-xs text-gray-400">
            Showing {filtered.length} of {incidents.length} incidents.
          </p>
        </main>
      </div>
      <MobileBottomNav />
      
      {/* SOS Modal */}
      <SOSPanicModal 
        isOpen={sosModalOpen} 
        onClose={() => setSOSModalOpen(false)} 
        profile={profile}
      />
    </div>
  )
}