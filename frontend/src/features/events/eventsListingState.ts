export interface EventsListingLocation {
  key: string
  pathname: string
  search: string
  hash: string
}

export interface EventsListingFilters {
  search: string
  category: string
  city: string
  format: string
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
const CATEGORIES = new Set([
  'technical',
  'cultural',
  'academic',
  'sports',
  'business',
  'entertainment',
  'social',
  'political',
  'workshop',
  'other',
])
const FORMATS = new Set(['offline', 'online', 'hybrid'])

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
    typeof filterValues.search === 'string' &&
    filterValues.search.length <= 500 &&
    (filterValues.category === '' ||
      (typeof filterValues.category === 'string' &&
        CATEGORIES.has(filterValues.category))) &&
    typeof filterValues.city === 'string' &&
    filterValues.city.length <= 150 &&
    (filterValues.format === '' ||
      (typeof filterValues.format === 'string' &&
        FORMATS.has(filterValues.format))) &&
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
