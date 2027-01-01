import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  getVenueDirectionsUrl,
  parseVenueCoordinates,
  toVenueCoordinateFields,
} from './venueCoordinates.ts'

test('parses valid stored coordinate pairs', () => {
  assert.deepEqual(
    parseVenueCoordinates('26.8467', '80.9462'),
    { latitude: 26.8467, longitude: 80.9462 },
  )
})

test('creates directions links to the exact venue coordinates', () => {
  assert.equal(
    getVenueDirectionsUrl({ latitude: 26.8467, longitude: 80.9462 }),
    'https://www.google.com/maps/dir/?api=1&destination=26.8467%2C80.9462',
  )
})

test('rejects partial, empty, non-numeric, and out-of-range coordinates', () => {
  for (const [latitude, longitude] of [
    [null, '80.9462'],
    ['26.8467', null],
    ['', '80.9462'],
    ['north', '80.9462'],
    ['90.01', '80.9462'],
    ['26.8467', '180.01'],
  ]) {
    assert.equal(parseVenueCoordinates(latitude, longitude), null)
  }
})

test('serializes coordinates as a complete pair or a complete null pair', () => {
  assert.deepEqual(
    toVenueCoordinateFields({ latitude: 26.8467, longitude: 80.9462 }),
    { venue_latitude: 26.8467, venue_longitude: 80.9462 },
  )
  assert.deepEqual(
    toVenueCoordinateFields(null),
    { venue_latitude: null, venue_longitude: null },
  )
  assert.deepEqual(
    toVenueCoordinateFields({ latitude: 26.8467, longitude: Number.NaN }),
    { venue_latitude: null, venue_longitude: null },
  )
})
