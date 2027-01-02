import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  buildEventMapParams,
  createMapRequestGate,
  getGeocodedEvents,
  getMapModeEventSelectionHandler,
  getMapResultState,
  normalizeMapViewport,
  updateMapFiltersSearch,
} from './discoverUtils.ts'
import { getEventsCategoryFromSearch } from '../events/eventsListingState.ts'

test('builds viewport params and forwards supported filters together', () => {
  assert.deepEqual(
    buildEventMapParams(
      { south: 26.7, west: 80.7, north: 27, east: 81.2 },
      {
        search: '  jazz night ',
        category: 'cultural',
        city: 'Lucknow',
        format: 'offline',
        dateFrom: '2027-01-10',
        dateTo: '2027-01-25',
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
      date_from: '2027-01-10',
      date_to: '2027-01-25',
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
        dateFrom: '',
        dateTo: '',
        upcoming: false,
        hubId: '',
      },
    ),
    { south: 26, west: 80, north: 27, east: 81 },
  )
})

test('uses the URL category as the canonical map API category filter', () => {
  const category = getEventsCategoryFromSearch('?category=workshop')

  assert.equal(category, 'workshop')
  assert.equal(
    buildEventMapParams(
      { south: 26, west: 80, north: 27, east: 81 },
      {
        search: '',
        category: category ?? '',
        city: '',
        format: '',
        dateFrom: '',
        dateTo: '',
        upcoming: false,
        hubId: '',
      },
    ).category,
    'workshop',
  )
})

test('Map filters stay URL-addressable without losing event focus or unrelated parameters', () => {
  const search = updateMapFiltersSearch(
    '?event=event-42&campaign=summer&category=other&category=sports',
    {
      search: '  venue  ',
      category: 'technical',
      city: 'Lucknow',
      format: 'hybrid',
      dateFrom: '2027-01-10',
      dateTo: '2027-01-11',
      upcoming: true,
      hubId: '',
    },
  )
  const params = new URLSearchParams(search)

  assert.equal(params.get('event'), 'event-42')
  assert.equal(params.get('campaign'), 'summer')
  assert.equal(params.get('category'), 'technical')
  assert.equal(params.getAll('category').length, 1)
  assert.equal(params.get('search'), 'venue')
  assert.equal(params.get('city'), 'Lucknow')
  assert.equal(params.get('format'), 'hybrid')
  assert.equal(params.get('date_from'), '2027-01-10')
  assert.equal(params.get('date_to'), '2027-01-11')
  assert.equal(params.get('upcoming'), 'true')
})

test('filters events without a valid coordinate pair from map results', () => {
  const events = [
    { id: 'one', venue_latitude: '26.8', venue_longitude: '80.9' },
    { id: 'two', venue_latitude: null, venue_longitude: '80.9' },
    { id: 'three', venue_latitude: '91', venue_longitude: '80.9' },
  ]

  assert.deepEqual(getGeocodedEvents(events), [events[0]])
})

test('Map mode keeps event-card selection connected to marker selection', () => {
  const event = { id: 'event-42' }
  let selectedEvent
  const selectEvent = (selected) => {
    selectedEvent = selected
  }

  const onSelect = getMapModeEventSelectionHandler('map', selectEvent)
  assert.equal(onSelect, selectEvent)
  onSelect(event)
  assert.equal(selectedEvent, event)
})

test('List mode removes map selection so EventCard can use its detail link', () => {
  const selectEvent = () => {}

  assert.equal(
    getMapModeEventSelectionHandler('list', selectEvent),
    undefined,
  )
})

test('normalizes global viewports and preserves antimeridian crossings', () => {
  assert.deepEqual(
    normalizeMapViewport({
      south: -95,
      west: 170,
      north: 95,
      east: 190,
    }),
    {
      south: -90,
      west: 170,
      north: 90,
      east: -170,
    },
  )

  assert.deepEqual(
    normalizeMapViewport({
      south: -80,
      west: -250,
      north: 80,
      east: 250,
    }),
    {
      south: -80,
      west: -180,
      north: 80,
      east: 180,
    },
  )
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
