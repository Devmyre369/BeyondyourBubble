import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildEventMapParams,
  createMapRequestGate,
  getGeocodedEvents,
  getMapResultState,
} from './discoverUtils.ts'

test('builds viewport params and forwards supported filters together', () => {
  assert.deepEqual(
    buildEventMapParams(
      { south: 26.7, west: 80.7, north: 27, east: 81.2 },
      {
        search: '  jazz night ',
        category: 'cultural',
        city: 'Lucknow',
        format: 'offline',
        upcoming: true,
        hubId: 'club-42',
      },
    ),
    {
      south: 26.7,
      west: 80.7,
      north: 27,
      east: 81.2,
      search: 'jazz night',
      category: 'cultural',
      city: 'Lucknow',
      format: 'offline',
      upcoming: true,
      hub_id: 'club-42',
    },
  )
})

test('omits empty filters while retaining all viewport bounds', () => {
  assert.deepEqual(
    buildEventMapParams(
      { south: 26, west: 80, north: 27, east: 81 },
      {
        search: '  ',
        category: '',
        city: '',
        format: '',
        upcoming: false,
        hubId: '',
      },
    ),
    { south: 26, west: 80, north: 27, east: 81 },
  )
})

test('filters events without a valid coordinate pair from map results', () => {
  const events = [
    { id: 'one', venue_latitude: '26.8', venue_longitude: '80.9' },
    { id: 'two', venue_latitude: null, venue_longitude: '80.9' },
    { id: 'three', venue_latitude: '91', venue_longitude: '80.9' },
  ]

  assert.deepEqual(getGeocodedEvents(events), [events[0]])
})

test('invalidates old viewport requests before they can update results', () => {
  const gate = createMapRequestGate()
  const firstRequest = gate.begin()
  const secondRequest = gate.begin()

  assert.equal(gate.isCurrent(firstRequest), false)
  assert.equal(gate.isCurrent(secondRequest), true)

  gate.invalidate(secondRequest)
  assert.equal(gate.isCurrent(secondRequest), false)
})

test('distinguishes empty and truncated map responses', () => {
  assert.equal(getMapResultState(0, false), 'empty')
  assert.equal(getMapResultState(1, false), 'ready')
  assert.equal(getMapResultState(200, true), 'truncated')
  assert.equal(getMapResultState(0, true), 'truncated-empty')
})
