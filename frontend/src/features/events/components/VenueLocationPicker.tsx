import { useRef } from 'react'
import L, { type Marker as LeafletMarker } from 'leaflet'
import {
  MapContainer,
  Marker,
  TileLayer,
  useMapEvents,
} from 'react-leaflet'

import type { VenueCoordinates } from './venueCoordinates'
import './venue-location-picker.css'
import 'leaflet/dist/leaflet.css'

const LUCKNOW_CENTER: [number, number] = [26.8467, 80.9462]
const DEVELOPMENT_TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const DEVELOPMENT_TILE_ATTRIBUTION = '&copy; OpenStreetMap contributors'

const markerIcon = L.divIcon({
  className: 'venue-location-marker',
  html: '<span></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

const configuredTileUrl = import.meta.env.VITE_MAP_TILE_URL?.trim() || ''
const configuredTileAttribution =
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION?.trim() || ''
const isDevelopmentTileFallback =
  import.meta.env.DEV && !configuredTileUrl
const tileUrl = configuredTileUrl || (
  isDevelopmentTileFallback ? DEVELOPMENT_TILE_URL : ''
)
const tileAttribution = configuredTileAttribution || (
  isDevelopmentTileFallback ? DEVELOPMENT_TILE_ATTRIBUTION : ''
)
const mapTilesConfigured = Boolean(tileUrl && tileAttribution)

function MapClickHandler({
  onSelect,
}: {
  onSelect: (coordinates: VenueCoordinates) => void
}) {
  useMapEvents({
    click: ({ latlng }) => {
      onSelect({
        latitude: latlng.lat,
        longitude: latlng.lng,
      })
    },
  })

  return null
}

function SelectedLocationMarker({
  coordinates,
  onSelect,
}: {
  coordinates: VenueCoordinates
  onSelect: (coordinates: VenueCoordinates) => void
}) {
  const markerRef = useRef<LeafletMarker | null>(null)

  return (
    <Marker
      ref={markerRef}
      position={[coordinates.latitude, coordinates.longitude]}
      icon={markerIcon}
      draggable
      eventHandlers={{
        dragend: () => {
          const marker = markerRef.current
          if (!marker) return

          const { lat, lng } = marker.getLatLng()
          onSelect({ latitude: lat, longitude: lng })
        },
      }}
    />
  )
}

export default function VenueLocationPicker({
  value,
  onChange,
}: {
  value: VenueCoordinates | null
  onChange: (coordinates: VenueCoordinates | null) => void
}) {
  const center: [number, number] = value
    ? [value.latitude, value.longitude]
    : LUCKNOW_CENTER

  return (
    <section className="venue-location-picker" aria-label="Venue map location">
      <div className="venue-location-picker-heading">
        <div>
          <h3>Map location <span>(optional)</span></h3>
          <p>Click the map to place a pin, or drag the pin to adjust it.</p>
        </div>
        <button
          type="button"
          className="venue-location-clear"
          onClick={() => onChange(null)}
          disabled={!value}
        >
          Clear location
        </button>
      </div>

      {mapTilesConfigured ? (
        <MapContainer
          className="venue-location-map"
          center={center}
          zoom={value ? 15 : 12}
          scrollWheelZoom
        >
          <TileLayer url={tileUrl} attribution={tileAttribution} />
          <MapClickHandler onSelect={onChange} />
          {value && (
            <SelectedLocationMarker
              coordinates={value}
              onSelect={onChange}
            />
          )}
        </MapContainer>
      ) : (
        <div className="venue-location-map-unavailable" role="status">
          Map tiles are not configured for this deployment. Set
          VITE_MAP_TILE_URL and VITE_MAP_TILE_ATTRIBUTION to an approved tile
          provider to select a location.
        </div>
      )}

      <div className="venue-location-coordinates" aria-live="polite">
        {value ? (
          <>
            <span>
              <strong>Latitude</strong> {value.latitude.toFixed(6)}
            </span>
            <span>
              <strong>Longitude</strong> {value.longitude.toFixed(6)}
            </span>
          </>
        ) : (
          <span>No map location selected</span>
        )}
      </div>
    </section>
  )
}
