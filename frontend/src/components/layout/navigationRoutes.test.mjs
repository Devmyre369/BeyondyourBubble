import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DISCOVER_ROUTE,
  LEGACY_MAP_ROUTE,
  MAP_ROUTE,
  isMapRoute,
  primaryNavigationItems,
} from './navigationRoutes.ts'

test('primary navigation exposes five independent destinations', () => {
  assert.deepEqual(
    primaryNavigationItems.map(({ label, path }) => [label, path]),
    [
      ['Home', '/home'],
      ['Map', '/map'],
      ['Discover', '/explore'],
      ['Events', '/events'],
      ['Clubs', '/clubs'],
    ],
  )
})

test('Map remains canonical while the old Discover route remains a Map alias', () => {
  assert.equal(MAP_ROUTE, '/map')
  assert.equal(LEGACY_MAP_ROUTE, '/discover')
  assert.equal(DISCOVER_ROUTE, '/explore')
  assert.equal(isMapRoute('/map'), true)
  assert.equal(isMapRoute('/discover'), true)
  assert.equal(isMapRoute('/discover/'), true)
  assert.equal(isMapRoute('/explore'), false)
})
