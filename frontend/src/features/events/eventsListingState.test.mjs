import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  getEventsListingRestorePages,
  readEventsListingSnapshot,
  saveEventsListingSnapshot,
  shouldRestoreEventsListingSnapshot,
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
      search: 'music',
      category: 'cultural',
      city: 'Toronto',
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
          search: '',
          category: 'unknown',
          city: '',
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
