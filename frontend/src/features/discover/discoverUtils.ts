import type {
  Event,
  EventCategory,
  EventFormat,
  EventMapParams,
} from '../../services/eventsApi'
import {
  parseVenueCoordinates,
  type VenueCoordinates,
} from '../events/components/venueCoordinates.ts'
import { isValidISODate } from '../events/eventsListingState.ts'

export interface EventMapViewport {
  south: number
  west: number
  north: number
  east: number
}

function normalizeLongitude(longitude: number) {
  const normalized = ((longitude + 180) % 360 + 360) % 360 - 180
  return normalized === -180 && longitude > 0 ? 180 : normalized
}

export function normalizeMapViewport(
  viewport: EventMapViewport,
): EventMapViewport {
  const longitudeSpan = viewport.east - viewport.west

  return {
    south: Math.min(90, Math.max(-90, viewport.south)),
    west: longitudeSpan >= 360 ? -180 : normalizeLongitude(viewport.west),
    north: Math.min(90, Math.max(-90, viewport.north)),
    east: longitudeSpan >= 360 ? 180 : normalizeLongitude(viewport.east),
  }
}

export interface DiscoverFilters {
  search: string
  category: EventCategory | ''
  city: string
  format: EventFormat | ''
  dateFrom: string
  dateTo: string
  upcoming: boolean
  hubId: string
}

export function getMapModeEventSelectionHandler(
  view: 'map' | 'list',
  onSelect: (event: Event) => void,
) {
  return view === 'map' ? onSelect : undefined
}

export function updateMapFiltersSearch(
  search: string,
  filters: DiscoverFilters,
) {
  const params = new URLSearchParams(search)
  for (const key of [
    'search',
    'category',
    'city',
    'format',
    'date_from',
    'date_to',
    'upcoming',
    'hub_id',
  ]) {
    params.delete(key)
  }

  if (filters.search.trim()) params.set('search', filters.search.trim())
  if (filters.category) params.set('category', filters.category)
  if (filters.city.trim()) params.set('city', filters.city.trim())
  if (filters.format) params.set('format', filters.format)
  if (isValidISODate(filters.dateFrom)) {
    params.set('date_from', filters.dateFrom)
  }
  if (
    isValidISODate(filters.dateTo) &&
    (!filters.dateFrom || filters.dateTo >= filters.dateFrom)
  ) {
    params.set('date_to', filters.dateTo)
  }
  if (filters.upcoming) params.set('upcoming', 'true')
  if (filters.hubId) params.set('hub_id', filters.hubId)

  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

export type MapResultState =
  | 'empty'
  | 'truncated-empty'
  | 'ready'
  | 'truncated'

export function buildEventMapParams(
  viewport: EventMapViewport,
  filters: DiscoverFilters,
): EventMapParams {
  const search = filters.search.trim()
  const city = filters.city.trim()

  return {
    south: viewport.south,
    west: viewport.west,
    north: viewport.north,
    east: viewport.east,
    ...(search ? { search } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(city ? { city } : {}),
    ...(filters.format ? { format: filters.format } : {}),
    ...(filters.dateFrom ? { date_from: filters.dateFrom } : {}),
    ...(filters.dateTo ? { date_to: filters.dateTo } : {}),
    ...(filters.upcoming ? { upcoming: true } : {}),
    ...(filters.hubId ? { hub_id: filters.hubId } : {}),
  }
}

export function getEventCoordinates(
  event: Pick<Event, 'venue_latitude' | 'venue_longitude'>,
): VenueCoordinates | null {
  return parseVenueCoordinates(
    event.venue_latitude,
    event.venue_longitude,
  )
}

export function getGeocodedEvents<T extends Pick<
  Event,
  'venue_latitude' | 'venue_longitude'
>>(events: T[]): T[] {
  return events.filter((event) => getEventCoordinates(event) !== null)
}

export function getMapResultState(
  eventCount: number,
  truncated: boolean,
): MapResultState {
  if (truncated) return eventCount === 0 ? 'truncated-empty' : 'truncated'
  return eventCount === 0 ? 'empty' : 'ready'
}

export function createMapRequestGate() {
  let latestRequestId = 0

  return {
    begin() {
      latestRequestId += 1
      return latestRequestId
    },
    isCurrent(requestId: number) {
      return requestId === latestRequestId
    },
    invalidate(requestId: number) {
      if (requestId === latestRequestId) latestRequestId += 1
    },
  }
}

