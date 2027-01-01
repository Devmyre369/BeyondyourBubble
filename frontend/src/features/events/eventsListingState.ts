import type {
  EventCategory,
  EventFormat,
} from '../../services/eventsApi'

export interface EventsListingLocation {
  key: string
  pathname: string
  search: string
  hash: string
  state?: unknown
}

export interface EventsListingFilters {
  category: string
  format: string
  search: string
  city: string
  dateFrom: string
  dateTo: string
  upcoming: boolean
}

export const EVENT_CATEGORIES: {
  value: EventCategory
  label: string
  navigationLabel: string
}[] = [
  { value: 'technical', label: 'Technical', navigationLabel: 'Technology' },
  { value: 'cultural', label: 'Cultural', navigationLabel: 'Culture' },
  { value: 'academic', label: 'Academic', navigationLabel: 'Academics' },
  { value: 'sports', label: 'Sports', navigationLabel: 'Sports' },
  {
    value: 'business',
    label: 'Business & Entrepreneurship',
    navigationLabel: 'Business',
  },
  {
    value: 'entertainment',
    label: 'Entertainment',
    navigationLabel: 'Entertainment',
  },
  {
    value: 'social',
    label: 'Social & Community',
    navigationLabel: 'Community',
  },
  {
    value: 'political',
    label: 'Political & Public Affairs',
    navigationLabel: 'Politics',
  },
  {
    value: 'workshop',
    label: 'Workshop & Seminar',
    navigationLabel: 'Workshops',
  },
  { value: 'other', label: 'Other', navigationLabel: 'Other' },
]

const CATEGORIES = new Set<string>(
  EVENT_CATEGORIES.map(({ value }) => value),
)
const FORMATS = new Set<string>(['offline', 'online', 'hybrid'])
const FILTER_QUERY_KEYS = [
  'category',
  'format',
  'search',
  'city',
  'date_from',
  'date_to',
  'upcoming',
]

export function isValidISODate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function getLocalDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getQuickDateRange(
  selection: 'today' | 'tomorrow' | 'weekend',
  now = new Date(),
) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let end = new Date(start)

  if (selection === 'tomorrow') {
    start.setDate(start.getDate() + 1)
    end = new Date(start)
  } else if (selection === 'weekend') {
    const daysUntilSaturday = (6 - start.getDay() + 7) % 7
    if (start.getDay() === 0) {
      end = new Date(start)
    } else {
      start.setDate(start.getDate() + daysUntilSaturday)
      end = new Date(start)
      end.setDate(end.getDate() + 1)
    }
  }

  return {
    dateFrom: getLocalDateString(start),
    dateTo: getLocalDateString(end),
  }
}

export function getEventsCategoryFromSearch(
  search: string,
): EventCategory | '' | null {
  const params = new URLSearchParams(search)
  if (!params.has('category')) return null

  const category = params.get('category') ?? ''
  return CATEGORIES.has(category as EventCategory)
    ? category as EventCategory
    : ''
}

export function getEventsFormatFromSearch(
  search: string,
): EventFormat | '' | null {
  const params = new URLSearchParams(search)
  if (!params.has('format')) return null

  const format = params.get('format') ?? ''
  return FORMATS.has(format as EventFormat)
    ? format as EventFormat
    : ''
}

function getTextFilterFromSearch(search: string, key: string) {
  const params = new URLSearchParams(search)
  if (!params.has(key)) return null
  return params.get(key) ?? ''
}

function getDateFilterFromSearch(search: string, key: string) {
  const params = new URLSearchParams(search)
  if (!params.has(key)) return null
  const value = params.get(key) ?? ''
  return isValidISODate(value) ? value : ''
}

export function updateEventCategorySearch(
  search: string,
  category: string,
) {
  const params = new URLSearchParams(search)
  params.delete('category')

  if (CATEGORIES.has(category as EventCategory)) {
    params.set('category', category)
  }

  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

export function getEventsCategoryNavigationLocation(
  location: Pick<EventsListingLocation, 'pathname' | 'search' | 'hash'>,
  category: string,
): Pick<EventsListingLocation, 'pathname' | 'search' | 'hash'> {
  const isEventsOrMapRoute =
    location.pathname === '/events' ||
    location.pathname === '/events/' ||
    location.pathname === '/map' ||
    location.pathname === '/map/' ||
    location.pathname === '/discover' ||
    location.pathname === '/discover/'
  const pathname = isEventsOrMapRoute ? location.pathname : '/events'

  return {
    pathname,
    search: updateEventCategorySearch(
      isEventsOrMapRoute ? location.search : '',
      category,
    ),
    hash: isEventsOrMapRoute ? location.hash : '',
  }
}

export function getInitialEventsListingFilters(
  search: string,
  fallback: EventsListingFilters | null,
): EventsListingFilters {
  const categoryFromUrl = getEventsCategoryFromSearch(search)
  const formatFromUrl = getEventsFormatFromSearch(search)
  const searchFromUrl = getTextFilterFromSearch(search, 'search')
  const cityFromUrl = getTextFilterFromSearch(search, 'city')
  const dateFromUrl = getDateFilterFromSearch(search, 'date_from')
  const dateToUrl = getDateFilterFromSearch(search, 'date_to')
  const params = new URLSearchParams(search)
  const upcomingFromUrl = params.has('upcoming')
    ? ['1', 'true', 'yes'].includes(params.get('upcoming') ?? '')
    : null
  const dateFrom =
    dateFromUrl !== null ? dateFromUrl : fallback?.dateFrom ?? ''
  const dateTo =
    dateToUrl !== null ? dateToUrl : fallback?.dateTo ?? ''
  const hasInvalidDate =
    (params.has('date_from') && !dateFromUrl) ||
    (params.has('date_to') && !dateToUrl)
  const validDateRange =
    hasInvalidDate || (dateFrom && dateTo && dateFrom > dateTo)
      ? { dateFrom: '', dateTo: '' }
      : { dateFrom, dateTo }

  return {
    category: categoryFromUrl !== null
      ? categoryFromUrl
      : fallback?.category ?? '',
    format: formatFromUrl !== null
      ? formatFromUrl
      : fallback?.format ?? '',
    search: searchFromUrl !== null
      ? searchFromUrl
      : fallback?.search ?? '',
    city: cityFromUrl !== null
      ? cityFromUrl
      : fallback?.city ?? '',
    ...validDateRange,
    upcoming: upcomingFromUrl !== null
      ? upcomingFromUrl
      : fallback?.upcoming ?? false,
  }
}

export function updateEventsListingSearch(
  search: string,
  filters: EventsListingFilters,
) {
  const params = new URLSearchParams(search)
  FILTER_QUERY_KEYS.forEach((key) => params.delete(key))

  if (CATEGORIES.has(filters.category as EventCategory)) {
    params.set('category', filters.category)
  }
  if (FORMATS.has(filters.format as EventFormat)) {
    params.set('format', filters.format)
  }
  if (filters.search.trim()) params.set('search', filters.search.trim())
  if (filters.city.trim()) params.set('city', filters.city.trim())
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

  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

export function getEventMapUrl(
  eventId: string,
  filters: Partial<EventsListingFilters> = {},
  coordinates?: { latitude: number; longitude: number },
) {
  const params = new URLSearchParams({ event: eventId })
  const dateFrom = filters.dateFrom ?? ''
  const dateTo = filters.dateTo ?? ''
  if (CATEGORIES.has(filters.category ?? '')) {
    params.set('category', filters.category ?? '')
  }
  if (FORMATS.has(filters.format ?? '')) {
    params.set('format', filters.format ?? '')
  }
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.city?.trim()) params.set('city', filters.city.trim())
  if (isValidISODate(dateFrom)) {
    params.set('date_from', dateFrom)
  }
  if (
    isValidISODate(dateTo) &&
    (!dateFrom || dateTo >= dateFrom)
  ) {
    params.set('date_to', dateTo)
  }
  if (filters.upcoming) params.set('upcoming', 'true')
  if (
    coordinates &&
    Number.isFinite(coordinates.latitude) &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    Number.isFinite(coordinates.longitude) &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  ) {
    params.set('lat', String(coordinates.latitude))
    params.set('lon', String(coordinates.longitude))
  }
  return `/map?${params.toString()}`
}

export function updateEventsListingLocation(
  location: Pick<EventsListingLocation, 'pathname' | 'search' | 'hash'>,
  filters: EventsListingFilters,
): Pick<EventsListingLocation, 'pathname' | 'search' | 'hash'> {
  return {
    pathname: location.pathname,
    search: updateEventsListingSearch(location.search, filters),
    hash: location.hash,
  }
}

export interface EventsListingSnapshot {
  version: 1
  locationKey: string
  pathname: string
  search: string
  hash: string
  filters: EventsListingFilters
  loadedPage: number
  scrollY: number
  savedAt: number
}

export interface SnapshotStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export function shouldRestoreEventsListingSnapshot(
  navigationType: 'POP' | 'PUSH' | 'REPLACE',
  documentNavigationType: string | undefined,
  entryWasPreviouslyMounted: boolean,
) {
  if (navigationType === 'PUSH') return false
  if (entryWasPreviouslyMounted) return true
  return (
    documentNavigationType === 'reload' ||
    documentNavigationType === 'back_forward'
  )
}

const STORAGE_PREFIX = 'byb:events-listing:v1:'
const SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60 * 1000
const MAX_RESTORABLE_PAGE = 250
function storageKey(locationKey: string) {
  return `${STORAGE_PREFIX}${encodeURIComponent(locationKey)}`
}

function isLocation(value: unknown): value is EventsListingLocation {
  if (!value || typeof value !== 'object') return false

  const location = value as Record<string, unknown>
  return (
    typeof location.key === 'string' &&
    location.key.length > 0 &&
    location.key.length <= 256 &&
    (location.pathname === '/events' ||
      location.pathname === '/events/') &&
    typeof location.search === 'string' &&
    (location.search === '' || location.search.startsWith('?')) &&
    typeof location.hash === 'string' &&
    (location.hash === '' || location.hash.startsWith('#'))
  )
}

export function isEventsListingSnapshot(
  value: unknown,
  location: EventsListingLocation,
  now = Date.now(),
): value is EventsListingSnapshot {
  if (!isLocation(location) || !value || typeof value !== 'object') {
    return false
  }

  const snapshot = value as Record<string, unknown>
  const filters = snapshot.filters
  if (!filters || typeof filters !== 'object') return false

  const filterValues = filters as Record<string, unknown>
  const savedAt = snapshot.savedAt
  const loadedPage = snapshot.loadedPage
  const scrollY = snapshot.scrollY

  return (
    snapshot.version === 1 &&
    snapshot.locationKey === location.key &&
    snapshot.pathname === location.pathname &&
    snapshot.search === location.search &&
    snapshot.hash === location.hash &&
    (filterValues.category === '' ||
      (typeof filterValues.category === 'string' &&
        CATEGORIES.has(filterValues.category))) &&
    (filterValues.format === '' ||
      (typeof filterValues.format === 'string' &&
        FORMATS.has(filterValues.format))) &&
    (filterValues.search === undefined ||
      (typeof filterValues.search === 'string' &&
        filterValues.search.length <= 1000)) &&
    (filterValues.city === undefined ||
      (typeof filterValues.city === 'string' &&
        filterValues.city.length <= 200)) &&
    (filterValues.dateFrom === undefined ||
      filterValues.dateFrom === '' ||
      (typeof filterValues.dateFrom === 'string' &&
        isValidISODate(filterValues.dateFrom))) &&
    (filterValues.dateTo === undefined ||
      filterValues.dateTo === '' ||
      (typeof filterValues.dateTo === 'string' &&
        isValidISODate(filterValues.dateTo))) &&
    (filterValues.upcoming === undefined ||
      typeof filterValues.upcoming === 'boolean') &&
    Number.isInteger(loadedPage) &&
    (loadedPage as number) >= 0 &&
    (loadedPage as number) <= MAX_RESTORABLE_PAGE &&
    typeof scrollY === 'number' &&
    Number.isFinite(scrollY) &&
    scrollY >= 0 &&
    scrollY <= 10_000_000 &&
    typeof savedAt === 'number' &&
    Number.isFinite(savedAt) &&
    savedAt <= now &&
    now - savedAt <= SNAPSHOT_MAX_AGE_MS
  )
}

export function readEventsListingSnapshot(
  location: EventsListingLocation,
  storage: SnapshotStorage,
  now = Date.now(),
): EventsListingSnapshot | null {
  if (!isLocation(location)) return null

  const key = storageKey(location.key)
  let serialized: string | null
  try {
    serialized = storage.getItem(key)
  } catch (error) {
    console.warn('Unable to read BYB Events listing state:', error)
    return null
  }

  if (!serialized) return null

  let value: unknown
  try {
    value = JSON.parse(serialized) as unknown
  } catch {
    removeSnapshot(storage, key)
    return null
  }

  if (!isEventsListingSnapshot(value, location, now)) {
    removeSnapshot(storage, key)
    return null
  }

  return value
}

export function saveEventsListingSnapshot(
  snapshot: EventsListingSnapshot,
  storage: SnapshotStorage,
): boolean {
  const location = {
    key: snapshot.locationKey,
    pathname: snapshot.pathname,
    search: snapshot.search,
    hash: snapshot.hash,
  }
  if (
    !isEventsListingSnapshot(snapshot, location, snapshot.savedAt)
  ) {
    if (isLocation(location)) {
      removeSnapshot(storage, storageKey(location.key))
    }
    return false
  }

  try {
    storage.setItem(
      storageKey(snapshot.locationKey),
      JSON.stringify(snapshot),
    )
    return true
  } catch (error) {
    console.warn('Unable to save BYB Events listing state:', error)
    return false
  }
}

export function getEventsListingRestorePages(
  snapshot: EventsListingSnapshot | number,
): number[] {
  const loadedPage =
    typeof snapshot === 'number' ? snapshot : snapshot.loadedPage
  const lastPage = Math.max(1, loadedPage)
  return Array.from({ length: lastPage }, (_, index) => index + 1)
}

function removeSnapshot(storage: SnapshotStorage, key: string) {
  try {
    storage.removeItem(key)
  } catch (error) {
    console.warn('Unable to remove invalid BYB Events listing state:', error)
  }
}
