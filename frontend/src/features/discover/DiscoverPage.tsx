import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import L, {
  type LatLngBounds,
  type Marker as LeafletMarker,
} from 'leaflet'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'

import EventCard from '../events/components/EventCard'
import { getMapTileConfig } from '../events/components/mapTileConfig'
import { getVenueDirectionsUrl } from '../events/components/venueCoordinates'
import {
  eventsApi,
  type Event,
  type EventCategory,
  type EventFormat,
} from '../../services/eventsApi'
import {
  EVENT_CATEGORIES,
  getEventsCategoryFromSearch,
} from '../events/eventsListingState'
import { hubsApi, type HubListItem } from '../../services/hubsApi'
import {
  buildEventMapParams,
  createMapRequestGate,
  getEventCoordinates,
  getGeocodedEvents,
  getMapModeEventSelectionHandler,
  getMapResultState,
  normalizeMapViewport,
  updateMapFiltersSearch,
  type DiscoverFilters,
  type EventMapViewport,
} from './discoverUtils'
import { isValidISODate } from '../events/eventsListingState'
import './discover.css'
import 'leaflet/dist/leaflet.css'

const LUCKNOW_CENTER: [number, number] = [26.8467, 80.9462]
const INITIAL_VIEWPORT: EventMapViewport = {
  south: 26.55,
  west: 80.55,
  north: 27.15,
  east: 81.35,
}

const CATEGORIES = EVENT_CATEGORIES.map(({ value, label }) => ({
  value,
  label,
}))

const FORMATS: { value: EventFormat; label: string }[] = [
  { value: 'offline', label: 'Offline' },
  { value: 'hybrid', label: 'Hybrid' },
]

const INITIAL_FILTERS: DiscoverFilters = {
  search: '',
  category: '',
  city: '',
  format: '',
  dateFrom: '',
  dateTo: '',
  upcoming: false,
  hubId: '',
}

const mapTileConfig = getMapTileConfig(
  import.meta.env.VITE_MAP_TILE_URL,
  import.meta.env.VITE_MAP_TILE_ATTRIBUTION,
  import.meta.env.DEV,
)

interface MapData {
  events: Event[]
  count: number
  truncated: boolean
  loading: boolean
  error: string
}

interface MapCenterRequest {
  center: [number, number]
  zoom: number
  key: string
}

function getFiltersFromSearch(search: string): DiscoverFilters {
  const params = new URLSearchParams(search)
  const requestedCategory = getEventsCategoryFromSearch(search) ?? ''
  const requestedFormat = params.get('format') ?? ''
  const dateFrom = params.get('date_from') ?? ''
  const dateTo = params.get('date_to') ?? ''
  const validDateFrom = isValidISODate(dateFrom) ? dateFrom : ''
  const validDateTo =
    isValidISODate(dateTo) &&
    (!validDateFrom || dateTo >= validDateFrom)
      ? dateTo
      : ''

  return {
    ...INITIAL_FILTERS,
    search: params.get('search') ?? '',
    category: requestedCategory as EventCategory | '',
    city: params.get('city') ?? '',
    format: (['offline', 'hybrid'].includes(requestedFormat)
      ? requestedFormat
      : '') as EventFormat | '',
    dateFrom: validDateFrom,
    dateTo: validDateTo,
    upcoming: ['1', 'true', 'yes'].includes(
      params.get('upcoming') ?? '',
    ),
    hubId: params.get('hub_id') ?? '',
  }
}

function viewportFromBounds(bounds: LatLngBounds): EventMapViewport {
  return normalizeMapViewport({
    south: bounds.getSouth(),
    west: bounds.getWest(),
    north: bounds.getNorth(),
    east: bounds.getEast(),
  })
}

function sameViewport(
  first: EventMapViewport | null,
  second: EventMapViewport,
) {
  return Boolean(
    first &&
      first.south === second.south &&
      first.west === second.west &&
      first.north === second.north &&
      first.east === second.east,
  )
}

function MapViewportReporter({
  active,
  onChange,
  centerRequest,
}: {
  active: boolean
  onChange: (viewport: EventMapViewport) => void
  centerRequest: MapCenterRequest | null
}) {
  const map = useMap()
  const reportBounds = useCallback(() => {
    if (!active) return
    onChange(viewportFromBounds(map.getBounds()))
  }, [active, map, onChange])

  useMapEvents({ moveend: reportBounds })

  useEffect(() => {
    if (!active) return

    const frame = window.requestAnimationFrame(() => {
      map.invalidateSize()
      reportBounds()
    })

    return () => window.cancelAnimationFrame(frame)
  }, [active, map, reportBounds])

  useEffect(() => {
    if (!centerRequest) return
    map.setView(centerRequest.center, centerRequest.zoom, {
      animate: false,
    })
  }, [centerRequest, map])

  return null
}

function formatEventDate(value: string | null) {
  if (!value) return 'Date to be announced'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date to be announced'

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatLabel(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function DiscoverEventMarker({
  event,
  selected,
  onSelect,
}: {
  event: Event
  selected: boolean
  onSelect: (event: Event) => void
}) {
  const markerRef = useRef<LeafletMarker | null>(null)
  const coordinates = getEventCoordinates(event)
  const icon = useMemo(
    () =>
      L.divIcon({
        className: `discover-event-marker${selected ? ' is-selected' : ''}`,
        html: '<span></span>',
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      }),
    [selected],
  )

  useEffect(() => {
    if (selected) markerRef.current?.openPopup()
  }, [selected])

  if (!coordinates) return null

  return (
    <Marker
      ref={markerRef}
      position={[coordinates.latitude, coordinates.longitude]}
      icon={icon}
      eventHandlers={{
        click: () => onSelect(event),
      }}
    >
      <Popup className="discover-event-popup">
        <div className="discover-popup-content">
          <span>
            {formatLabel(event.category)} · {formatEventDate(event.starts_at)}
          </span>
          <strong>{event.title}</strong>
          <p>
            {[event.venue_name, event.city].filter(Boolean).join(' · ') ||
              'Location details coming soon'}
          </p>
          {event.venue_address && <p>{event.venue_address}</p>}
          <a
            href={getVenueDirectionsUrl(coordinates)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Get directions <span aria-hidden="true">↗</span>
          </a>
          <Link to={`/events/${encodeURIComponent(event.id)}`}>
            View event details <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Popup>
    </Marker>
  )
}

export default function DiscoverPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const searchParams = new URLSearchParams(location.search)
  const categoryFromUrl =
    getEventsCategoryFromSearch(location.search) ?? ''
  const focusEventId = searchParams.get('event') ?? ''
  const focusLatitudeParam = searchParams.get('lat')
  const focusLongitudeParam = searchParams.get('lon')
  const focusCenterRequest = useMemo(() => {
    if (!focusEventId || !focusLatitudeParam || !focusLongitudeParam) {
      return null
    }

    const latitude = Number(focusLatitudeParam)
    const longitude = Number(focusLongitudeParam)
    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null
    }

    return {
      center: [latitude, longitude] as [number, number],
      zoom: 15,
      key: `event-${focusEventId}`,
    }
  }, [focusEventId, focusLatitudeParam, focusLongitudeParam])
  const [viewport, setViewport] =
    useState<EventMapViewport>(INITIAL_VIEWPORT)
  const filters = useMemo(
    () => getFiltersFromSearch(location.search),
    [location.search],
  )
  const [mapData, setMapData] = useState<MapData>({
    events: [],
    count: 0,
    truncated: false,
    loading: true,
    error: '',
  })
  const [selectedMapEventId, setSelectedMapEventId] = useState('')
  const [locationCenterRequest, setLocationCenterRequest] =
    useState<MapCenterRequest | null>(null)
  const [locationError, setLocationError] = useState('')
  const [locating, setLocating] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map')
  const [resultsPanelCollapsed, setResultsPanelCollapsed] = useState(false)
  const [organizerSearch, setOrganizerSearch] = useState('')
  const [organizers, setOrganizers] = useState<HubListItem[]>([])
  const [selectedOrganizer, setSelectedOrganizer] =
    useState<HubListItem | null>(null)
  const [organizerLoading, setOrganizerLoading] = useState(false)
  const [organizerError, setOrganizerError] = useState('')
  const [requestGate] = useState(createMapRequestGate)
  const centerRequest = locationCenterRequest ?? focusCenterRequest
  const selectedEventId =
    selectedMapEventId || (focusCenterRequest ? focusEventId : '')
  const focusError =
    focusEventId && !focusCenterRequest
      ? 'This event link does not include a valid public map location.'
      : ''

  const mapParams = useMemo(
    () =>
      buildEventMapParams(viewport, {
        ...filters,
        category: categoryFromUrl,
      }),
    [categoryFromUrl, filters, viewport],
  )

  useEffect(() => {
    const requestId = requestGate.begin()
    const timeout = window.setTimeout(() => {
      if (!requestGate.isCurrent(requestId)) return

      setMapData((previous) => ({
        ...previous,
        loading: true,
        error: '',
      }))

      void eventsApi
        .getMapEvents(mapParams)
        .then((response) => {
          if (!requestGate.isCurrent(requestId)) return

          const events = getGeocodedEvents(response.results)
          setMapData({
            events,
            count: response.count,
            truncated: response.truncated,
            loading: false,
            error: '',
          })
          setSelectedMapEventId((previous) =>
            events.some((event) => event.id === previous) ? previous : '',
          )
        })
        .catch((error: unknown) => {
          if (!requestGate.isCurrent(requestId)) return

          console.error('Unable to load geographic event discovery:', error)
          setMapData((previous) => ({
            ...previous,
            loading: false,
            error: 'Events could not be loaded. Please try again.',
          }))
        })
    }, 280)

    return () => {
      window.clearTimeout(timeout)
      requestGate.invalidate(requestId)
    }
  }, [mapParams, requestGate, retryCount])

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(() => {
      setOrganizerLoading(true)
      setOrganizerError('')

      void hubsApi
        .getHubs({
          search: organizerSearch.trim() || undefined,
          page: 1,
        })
        .then((response) => {
          if (active) setOrganizers(response.results)
        })
        .catch((error: unknown) => {
          if (!active) return
          console.error('Unable to load Club organizer options:', error)
          setOrganizerError('Club organizers could not be loaded.')
        })
        .finally(() => {
          if (active) setOrganizerLoading(false)
        })
    }, 220)

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [organizerSearch])

  const updateFilter = <K extends keyof DiscoverFilters>(
    key: K,
    value: DiscoverFilters[K],
  ) => {
    const nextFilters = { ...filters, [key]: value }
    const search = updateMapFiltersSearch(
      location.search,
      nextFilters,
    )
    if (search === location.search) return
    navigate(
      {
        pathname: location.pathname,
        search,
        hash: location.hash,
      },
      {
        state: location.state,
        replace: key === 'search' || key === 'city',
      },
    )
  }

  const updateViewport = useCallback((nextViewport: EventMapViewport) => {
    setViewport((previous) =>
      sameViewport(previous, nextViewport) ? previous : nextViewport,
    )
  }, [])

  const selectEvent = useCallback((event: Event) => {
    setSelectedMapEventId(event.id)
  }, [])

  const selectedEvent = mapData.events.find(
    (event) => event.id === selectedEventId,
  )
  const resultState = getMapResultState(
    mapData.events.length,
    mapData.truncated,
  )
  const isResultsPanelCollapsed =
    resultsPanelCollapsed && mobileView === 'map'
  const activeFilterCount =
    Number(Boolean(filters.search.trim())) +
    Number(Boolean(categoryFromUrl)) +
    Number(Boolean(filters.city.trim())) +
    Number(Boolean(filters.format)) +
    Number(Boolean(filters.dateFrom || filters.dateTo)) +
    Number(filters.upcoming) +
    Number(Boolean(filters.hubId))

  const organizerOptions = useMemo(() => {
    if (
      !selectedOrganizer ||
      organizers.some((organizer) => organizer.id === selectedOrganizer.id)
    ) {
      return organizers
    }
    return [selectedOrganizer, ...organizers]
  }, [organizers, selectedOrganizer])

  const clearFilters = () => {
    setOrganizerSearch('')
    setSelectedOrganizer(null)
    const search = updateMapFiltersSearch(
      location.search,
      INITIAL_FILTERS,
    )
    if (search !== location.search) {
      navigate(
        {
          pathname: location.pathname,
          search,
          hash: location.hash,
        },
        { state: location.state },
      )
    }
  }

  const requestCurrentLocation = () => {
    setLocationError('')
    if (!navigator.geolocation) {
      setLocationError('Location access is not available in this browser.')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocationCenterRequest({
          center: [
            position.coords.latitude,
            position.coords.longitude,
          ],
          zoom: 14,
          key: `location-${Date.now()}`,
        })
        setLocating(false)
      },
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was denied. Allow access in browser settings and try again.'
            : error.code === error.POSITION_UNAVAILABLE
              ? 'Your current location is unavailable.'
              : 'The location request timed out. Please try again.'
        setLocationError(message)
        setLocating(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    )
  }

  return (
    <main
      className={`discover-page is-${mobileView}-view`}
      aria-labelledby="discover-title"
    >
      <header className="discover-header">
        <div className="discover-heading">
          <span className="discover-eyebrow">BYB MAP</span>
          <h1 id="discover-title">Explore events by location</h1>
          <p>Find public events, venues, and directions on the map.</p>
        </div>

        <div className="discover-toolbar">
          <label className="discover-search">
            <span className="discover-visually-hidden">Search events</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.8" cy="10.8" r="6.8" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              type="search"
              value={filters.search}
              placeholder="Search event, venue, or address"
              onChange={(event) =>
                updateFilter('search', event.currentTarget.value)
              }
            />
          </label>

          <button
            type="button"
            className={`discover-filter-toggle${filtersOpen ? ' is-open' : ''}`}
            aria-expanded={filtersOpen}
            aria-controls="discover-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M3 5h14M5.5 10h9M8 15h4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            Filters
            {activeFilterCount > 0 && (
              <span>{activeFilterCount}</span>
            )}
          </button>
        </div>

        {filtersOpen && (
          <section
            className="discover-filters"
            id="discover-filters"
            aria-label="Event filters"
          >
            <label>
              Category
              <select
                value={categoryFromUrl}
                onChange={(event) =>
                  updateFilter(
                    'category',
                    event.currentTarget.value as EventCategory | '',
                  )
                }
              >
                <option value="">All categories</option>
                {CATEGORIES.map((category) => (
                  <option value={category.value} key={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              City
              <input
                value={filters.city}
                placeholder="Any city"
                onChange={(event) =>
                  updateFilter('city', event.currentTarget.value)
                }
              />
            </label>

            <label>
              Format
              <select
                value={filters.format}
                onChange={(event) =>
                  updateFilter(
                    'format',
                    event.currentTarget.value as EventFormat | '',
                  )
                }
              >
                <option value="">All formats</option>
                {FORMATS.map((format) => (
                  <option value={format.value} key={format.value}>
                    {format.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              From
              <input
                type="date"
                max={filters.dateTo || undefined}
                value={filters.dateFrom}
                onChange={(event) =>
                  updateFilter('dateFrom', event.currentTarget.value)
                }
              />
            </label>

            <label>
              Through
              <input
                type="date"
                min={filters.dateFrom || undefined}
                value={filters.dateTo}
                onChange={(event) =>
                  updateFilter('dateTo', event.currentTarget.value)
                }
              />
            </label>

            <div className="discover-organizer-filter">
              <label htmlFor="discover-organizer-search">
                Find Club organizer
              </label>
              <input
                id="discover-organizer-search"
                type="search"
                value={organizerSearch}
                placeholder="Search Clubs"
                onChange={(event) =>
                  setOrganizerSearch(event.currentTarget.value)
                }
              />
              <select
                aria-label="Filter by Club organizer"
                value={filters.hubId}
                onChange={(event) => {
                  const hubId = event.currentTarget.value
                  const selected = organizers.find(
                    (organizer) => organizer.id === hubId,
                  )
                  setSelectedOrganizer(selected ?? null)
                  updateFilter('hubId', hubId)
                }}
              >
                <option value="">
                  {organizerLoading
                    ? 'Loading organizers…'
                    : 'All Club organizers'}
                </option>
                {organizerOptions.map((organizer) => (
                  <option value={organizer.id} key={organizer.id}>
                    {organizer.name}
                    {organizer.city ? ` · ${organizer.city}` : ''}
                  </option>
                ))}
              </select>
              {organizerError && (
                <span className="discover-filter-error" role="alert">
                  {organizerError}
                </span>
              )}
            </div>

            <label className="discover-upcoming-filter">
              <input
                type="checkbox"
                checked={filters.upcoming}
                onChange={(event) =>
                  updateFilter('upcoming', event.currentTarget.checked)
                }
              />
              Upcoming events only
            </label>

            {activeFilterCount > 0 && (
              <button
                type="button"
                className="discover-clear-filters"
                onClick={clearFilters}
              >
                Clear filters
              </button>
            )}
          </section>
        )}
      </header>

      <div
        className="discover-view-switch"
        role="group"
        aria-label="Choose map or list view"
      >
        <button
          type="button"
          aria-pressed={mobileView === 'map'}
          onClick={() => setMobileView('map')}
        >
          Map
        </button>
        <button
          type="button"
          aria-pressed={mobileView === 'list'}
          onClick={() => setMobileView('list')}
        >
          List
        </button>
      </div>

      <div className={`discover-layout is-${mobileView}-view`}>
        <section className="discover-map-panel" aria-label="Event map">
          <div className="discover-map-heading">
            <div>
              <strong>Map</strong>
              <span>
                {mapData.loading
                  ? 'Updating this area…'
                  : `${mapData.events.length} mapped ${
                      mapData.events.length === 1 ? 'event' : 'events'
                    }`}
              </span>
            </div>
            <button
              type="button"
              className="discover-location-button"
              onClick={requestCurrentLocation}
              disabled={locating}
            >
              {locating ? 'Locating…' : 'Use my location'}
            </button>
          </div>
          {(focusError || locationError) && (
            <p className="discover-location-message" role="alert">
              {focusError || locationError}
            </p>
          )}

          {mapTileConfig ? (
            <MapContainer
              className="discover-map"
              center={LUCKNOW_CENTER}
              zoom={12}
              scrollWheelZoom
            >
              <TileLayer
                url={mapTileConfig.url}
                attribution={mapTileConfig.attribution}
              />
              <MapViewportReporter
                active={mobileView === 'map'}
                onChange={updateViewport}
                centerRequest={centerRequest}
              />
              {mapData.events.map((event) => (
                <DiscoverEventMarker
                  key={event.id}
                  event={event}
                  selected={event.id === selectedEventId}
                  onSelect={selectEvent}
                />
              ))}
            </MapContainer>
          ) : (
            <div className="discover-map-unavailable" role="status">
              <strong>Map tiles are not configured</strong>
              <span>
                Set VITE_MAP_TILE_URL and VITE_MAP_TILE_ATTRIBUTION to an
                approved tile provider. The event list is still available.
              </span>
            </div>
          )}
        </section>

        <section
          className={`discover-results-panel${isResultsPanelCollapsed ? ' is-collapsed' : ''}`}
          aria-label="Events in the current map area"
        >
          <div className="discover-results-heading">
            <div className="discover-results-title">
              <strong>Events in this area</strong>
              <span>
                {mapData.loading
                  ? 'Loading…'
                  : `${mapData.count} ${
                      mapData.count === 1 ? 'event' : 'events'
                    }`}
              </span>
            </div>
            <button
              type="button"
              className="discover-results-toggle"
              aria-label={
                isResultsPanelCollapsed
                  ? 'Expand event results'
                  : 'Collapse event results'
              }
              aria-expanded={!isResultsPanelCollapsed}
              aria-controls="discover-results-content"
              onClick={() =>
                setResultsPanelCollapsed((collapsed) => !collapsed)
              }
            >
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path
                  d={
                    isResultsPanelCollapsed
                      ? 'm8 4 6 6-6 6'
                      : 'm12 4-6 6 6 6'
                  }
                />
              </svg>
            </button>
          </div>

          <div
            id="discover-results-content"
            className="discover-results-content"
            hidden={isResultsPanelCollapsed}
          >
            {mapData.truncated && (
              <p className="discover-truncated-note" role="status">
                Showing up to 200 mapped events. Zoom in to narrow the area and
                see more precise results.
              </p>
            )}

            {mapData.error && (
              <div className="discover-error" role="alert">
                <span>{mapData.error}</span>
                <button
                  type="button"
                  onClick={() => setRetryCount((count) => count + 1)}
                >
                  Retry
                </button>
              </div>
            )}

            {mapData.loading && mapData.events.length === 0 && (
              <div className="discover-state" role="status">
                <span className="discover-spinner" aria-hidden="true" />
                Finding events in this area…
              </div>
            )}

            {mapData.events.length > 0 && (
              <div className="discover-event-list">
                {mapData.events.map((event) => (
                  <div
                    className={`discover-event-card${
                      event.id === selectedEventId ? ' is-selected' : ''
                    }`}
                    key={event.id}
                  >
                    <EventCard
                      event={event}
                      compact
                      onSelect={getMapModeEventSelectionHandler(
                        mobileView,
                        selectEvent,
                      )}
                    />
                  </div>
                ))}
              </div>
            )}

            {!mapData.loading &&
              !mapData.error &&
              (resultState === 'empty' ||
                resultState === 'truncated-empty') && (
                <div
                  className="discover-state discover-empty-state"
                  role="status"
                >
                  <strong>No mapped events match this view</strong>
                  <p>
                    Try moving the map or clearing filters. Events without map
                    locations are still listed in the event catalogue.
                  </p>
                  <Link to="/events">Browse all events</Link>
                </div>
              )}

            {selectedEvent && (
              <p className="discover-selection-status" role="status">
                Selected: {selectedEvent.title}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
