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

export interface EventMapViewport {
  south: number
  west: number
  north: number
  east: number
}

export interface DiscoverFilters {
  search: string
  category: EventCategory | ''
  city: string
  format: EventFormat | ''
  upcoming: boolean
  hubId: string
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

