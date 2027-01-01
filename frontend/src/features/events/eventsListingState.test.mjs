import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  EVENT_CATEGORIES,
  getEventsCategoryFromSearch,
  getEventsCategoryNavigationLocation,
  getEventMapUrl,
  getEventsFormatFromSearch,
  getInitialEventsListingFilters,
  getEventsListingRestorePages,
  getQuickDateRange,
  isValidISODate,
  readEventsListingSnapshot,
  saveEventsListingSnapshot,
  shouldRestoreEventsListingSnapshot,
  updateEventCategorySearch,
  updateEventsListingLocation,
  updateEventsListingSearch,
} from './eventsListingState.ts'

function createStorage() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  }
}

function makeSnapshot(overrides = {}) {
  return {
    version: 1,
    locationKey: 'events-entry',
    pathname: '/events',
    search: '',
    hash: '',
    filters: {
      category: 'cultural',
      format: 'offline',
    },
    loadedPage: 3,
    scrollY: 840,
    savedAt: 10_000,
    ...overrides,
  }
}

const location = {
  key: 'events-entry',
  pathname: '/events',
  search: '',
  hash: '',
}

test('stores and restores a snapshot for the matching history entry', () => {
  const storage = createStorage()
  const snapshot = makeSnapshot()

  assert.equal(saveEventsListingSnapshot(snapshot, storage), true)
  assert.deepEqual(
    readEventsListingSnapshot(location, storage, 11_000),
    snapshot,
  )
})

test('exposes all existing event categories with the requested navigation labels', () => {
  assert.deepEqual(
    EVENT_CATEGORIES.map(({ value, navigationLabel }) => [
      value,
      navigationLabel,
    ]),
    [
      ['technical', 'Technology'],
      ['cultural', 'Culture'],
      ['academic', 'Academics'],
      ['sports', 'Sports'],
      ['business', 'Business'],
      ['entertainment', 'Entertainment'],
      ['social', 'Community'],
      ['political', 'Politics'],
      ['workshop', 'Workshops'],
      ['other', 'Other'],
    ],
  )
})

test('updates category and format while preserving view and unrelated parameters', () => {
  const updatedSearch = updateEventsListingSearch(
    '?view=scheduled&campaign=community&category=other&category=sports&format=offline',
    {
      category: 'technical',
      format: 'hybrid',
      search: '',
      city: '',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
  const params = new URLSearchParams(updatedSearch)

  assert.deepEqual(params.getAll('category'), ['technical'])
  assert.deepEqual(params.getAll('format'), ['hybrid'])
  assert.equal(params.get('view'), 'scheduled')
  assert.equal(params.get('campaign'), 'community')
})

test('category URL updates preserve the route and hash', () => {
  assert.deepEqual(
    updateEventsListingLocation(
      {
        pathname: '/events',
        search: '?view=happening&campaign=community',
        hash: '#event-list',
      },
      {
        category: 'sports',
        format: 'offline',
        search: '',
        city: '',
        dateFrom: '',
        dateTo: '',
        upcoming: false,
      },
    ),
    {
      pathname: '/events',
      search: '?view=happening&campaign=community&category=sports&format=offline',
      hash: '#event-list',
    },
  )
})

test('All Events removes only category and keeps format and other filters', () => {
  const updatedSearch = updateEventsListingSearch(
    '?view=ended&category=technical&format=online&campaign=fall',
    {
      category: '',
      format: 'online',
      search: '',
      city: '',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
  const params = new URLSearchParams(updatedSearch)

  assert.equal(params.has('category'), false)
  assert.equal(params.get('format'), 'online')
  assert.equal(params.get('view'), 'ended')
  assert.equal(params.get('campaign'), 'fall')
})

test('URL filters override snapshots and invalid category values select All Events', () => {
  assert.deepEqual(
    getInitialEventsListingFilters(
      '?category=technical',
      { category: 'cultural', format: 'offline' },
    ),
    {
      category: 'technical',
      format: 'offline',
      search: '',
      city: '',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
  assert.deepEqual(
    getInitialEventsListingFilters(
      '?category=not-a-category&format=hybrid',
      { category: 'cultural', format: 'offline' },
    ),
    {
      category: '',
      format: 'hybrid',
      search: '',
      city: '',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
  assert.deepEqual(
    getInitialEventsListingFilters(
      '',
      { category: 'cultural', format: 'offline' },
    ),
    {
      category: 'cultural',
      format: 'offline',
      search: '',
      city: '',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
})

test('browser history entries recover their category and format from the URL', () => {
  assert.equal(getEventsCategoryFromSearch('?category=technical'), 'technical')
  assert.equal(getEventsFormatFromSearch('?category=technical&format=offline'), 'offline')
  assert.equal(
    shouldRestoreEventsListingSnapshot('POP', 'navigate', true),
    true,
  )
  assert.equal(getEventsCategoryFromSearch('?category=cultural'), 'cultural')
})

test('global Events category menu selects canonical categories and preserves active Events/Map URL state', () => {
  for (const { value } of EVENT_CATEGORIES) {
    assert.deepEqual(
      getEventsCategoryNavigationLocation(
        {
          pathname: '/home',
          search: '?feed=following',
          hash: '#top',
        },
        value,
      ),
      {
        pathname: '/events',
        search: `?category=${value}`,
        hash: '',
      },
    )
  }

  assert.deepEqual(
    getEventsCategoryNavigationLocation(
      {
        pathname: '/events',
        search: '?view=ended&format=online&campaign=summer&category=other',
        hash: '#results',
      },
      'technical',
    ),
    {
      pathname: '/events',
      search: '?view=ended&format=online&campaign=summer&category=technical',
      hash: '#results',
    },
  )

  assert.deepEqual(
    getEventsCategoryNavigationLocation(
      {
        pathname: '/map',
        search: '?city=Lucknow&category=other',
        hash: '#map',
      },
      '',
    ),
    {
      pathname: '/map',
      search: '?city=Lucknow',
      hash: '#map',
    },
  )
})

test('date, search, city, and upcoming filters use canonical URL values', () => {
  const updatedSearch = updateEventsListingSearch(
    '?view=scheduled&format=online&category=cultural&campaign=fall&date_from=invalid',
    {
      category: 'technical',
      format: 'hybrid',
      search: '  robotics  ',
      city: 'Lucknow',
      dateFrom: '2027-04-10',
      dateTo: '2027-04-12',
      upcoming: true,
    },
  )
  const params = new URLSearchParams(updatedSearch)

  assert.equal(params.get('category'), 'technical')
  assert.equal(params.get('format'), 'hybrid')
  assert.equal(params.get('search'), 'robotics')
  assert.equal(params.get('city'), 'Lucknow')
  assert.equal(params.get('date_from'), '2027-04-10')
  assert.equal(params.get('date_to'), '2027-04-12')
  assert.equal(params.get('upcoming'), 'true')
  assert.equal(params.get('view'), 'scheduled')
  assert.equal(params.get('campaign'), 'fall')
  assert.equal(params.getAll('category').length, 1)
})

test('invalid URL categories and dates safely override stale snapshots', () => {
  assert.deepEqual(
    getInitialEventsListingFilters(
      '?category=not-a-category&date_from=2027-02-31&date_to=2027-03-01',
      {
        category: 'cultural',
        format: 'offline',
        search: 'old search',
        city: 'Delhi',
        dateFrom: '2027-04-01',
        dateTo: '2027-04-02',
        upcoming: true,
      },
    ),
    {
      category: '',
      format: 'offline',
      search: 'old search',
      city: 'Delhi',
      dateFrom: '',
      dateTo: '',
      upcoming: true,
    },
  )
})

test('All Events clears only category and date clearing preserves other filters', () => {
  const updatedSearch = updateEventsListingSearch(
    '?view=ended&category=technical&format=online&date_from=2027-04-10&date_to=2027-04-10&campaign=fall',
    {
      category: '',
      format: 'online',
      search: 'robotics',
      city: 'Lucknow',
      dateFrom: '',
      dateTo: '',
      upcoming: false,
    },
  )
  const params = new URLSearchParams(updatedSearch)

  assert.equal(params.has('category'), false)
  assert.equal(params.has('date_from'), false)
  assert.equal(params.has('date_to'), false)
  assert.equal(params.get('format'), 'online')
  assert.equal(params.get('search'), 'robotics')
  assert.equal(params.get('city'), 'Lucknow')
  assert.equal(params.get('view'), 'ended')
  assert.equal(params.get('campaign'), 'fall')
})

test('quick date ranges use local calendar dates and event map links carry filters', () => {
  assert.deepEqual(
    getQuickDateRange('today', new Date(2027, 3, 10, 23, 45)),
    { dateFrom: '2027-04-10', dateTo: '2027-04-10' },
  )
  assert.deepEqual(
    getQuickDateRange('tomorrow', new Date(2027, 3, 10)),
    { dateFrom: '2027-04-11', dateTo: '2027-04-11' },
  )
  assert.equal(isValidISODate('2027-02-31'), false)
  assert.equal(
    getEventMapUrl('event-id', {
      category: 'technical',
      format: 'offline',
      dateFrom: '2027-04-10',
      dateTo: '2027-04-11',
    }, { latitude: 26.8, longitude: 80.9 }),
    '/map?event=event-id&category=technical&format=offline&date_from=2027-04-10&date_to=2027-04-11&lat=26.8&lon=80.9',
  )
})

test('requires the same existing URL without adding filter query parameters', () => {
  const storage = createStorage()
  const currentLocation = {
    ...location,
    search: '?campaign=community',
    hash: '#events',
  }
  const snapshot = makeSnapshot({
    search: currentLocation.search,
    hash: currentLocation.hash,
  })

  assert.equal(saveEventsListingSnapshot(snapshot, storage), true)
  assert.deepEqual(
    readEventsListingSnapshot(currentLocation, storage, 11_000),
    snapshot,
  )
  assert.equal(
    readEventsListingSnapshot(location, storage, 11_000),
    null,
  )
})

test('restores every previously loaded page in order', () => {
  const storage = createStorage()
  const snapshot = makeSnapshot()
  saveEventsListingSnapshot(snapshot, storage)

  const restored = readEventsListingSnapshot(location, storage, 11_000)
  assert.ok(restored)
  assert.deepEqual(getEventsListingRestorePages(restored), [1, 2, 3])
  assert.deepEqual(
    getEventsListingRestorePages(
      makeSnapshot({ loadedPage: 0 }),
    ),
    [1],
  )
})

test('removes expired, mismatched, and malformed snapshots', () => {
  const expiredStorage = createStorage()
  saveEventsListingSnapshot(makeSnapshot(), expiredStorage)
  assert.equal(
    readEventsListingSnapshot(
      location,
      expiredStorage,
      10_000 + 24 * 60 * 60 * 1000 + 1,
    ),
    null,
  )
  assert.equal(expiredStorage.values.size, 0)

  const mismatchedStorage = createStorage()
  mismatchedStorage.setItem(
    'byb:events-listing:v1:events-entry',
    JSON.stringify(makeSnapshot({ locationKey: 'another-entry' })),
  )
  assert.equal(
    readEventsListingSnapshot(
      location,
      mismatchedStorage,
      11_000,
    ),
    null,
  )
  assert.equal(mismatchedStorage.values.size, 0)

  const malformedStorage = createStorage()
  malformedStorage.setItem(
    'byb:events-listing:v1:events-entry',
    JSON.stringify(makeSnapshot({ loadedPage: 1000 })),
  )
  assert.equal(
    readEventsListingSnapshot(location, malformedStorage, 11_000),
    null,
  )
  assert.equal(malformedStorage.values.size, 0)

  const invalidJsonStorage = createStorage()
  invalidJsonStorage.setItem(
    'byb:events-listing:v1:events-entry',
    '{invalid json',
  )
  assert.equal(
    readEventsListingSnapshot(location, invalidJsonStorage, 11_000),
    null,
  )
  assert.equal(invalidJsonStorage.values.size, 0)
})

test('does not save invalid snapshots', () => {
  const storage = createStorage()
  saveEventsListingSnapshot(makeSnapshot(), storage)
  assert.equal(
    saveEventsListingSnapshot(
      makeSnapshot({
        filters: {
          category: 'unknown',
          format: '',
        },
      }),
      storage,
    ),
    false,
  )
  assert.equal(storage.values.size, 0)
})

test('only restores existing entries, refreshes, and browser history loads', () => {
  assert.equal(shouldRestoreEventsListingSnapshot('POP', 'navigate', false), false)
  assert.equal(shouldRestoreEventsListingSnapshot('POP', 'navigate', true), true)
  assert.equal(shouldRestoreEventsListingSnapshot('POP', 'reload', false), true)
  assert.equal(
    shouldRestoreEventsListingSnapshot('POP', 'back_forward', false),
    true,
  )
  assert.equal(shouldRestoreEventsListingSnapshot('PUSH', 'reload', true), false)
})
