import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createInitialNavigationTrail,
  getBackNavigationCommand,
  getBackNavigationDelta,
  getBackNavigationDestination,
  parseNavigationTrail,
  updateNavigationTrail,
} from './navigationHistory.ts'

function entry(key, pathname, search = '', hash = '', state = null) {
  return { key, pathname, search, hash, state }
}

function startAt(location) {
  return createInitialNavigationTrail(location, null, 'navigate')
}

test('A to B to C, Back to B, then native Back to A tracks browser entries', () => {
  const a = entry('a', '/home')
  const b = entry('b', '/events')
  const c = entry('c', '/events/42')
  let trail = startAt(a)
  trail = updateNavigationTrail(trail, b, 'PUSH')
  trail = updateNavigationTrail(trail, c, 'PUSH')

  assert.deepEqual(getBackNavigationCommand(trail, '/home'), {
    type: 'POP',
    delta: -1,
  })
  assert.equal(getBackNavigationDelta(trail), -1)
  trail = updateNavigationTrail(trail, b, 'POP')
  assert.equal(trail.index, 1)

  assert.deepEqual(getBackNavigationCommand(trail, '/home'), {
    type: 'POP',
    delta: -1,
  })
  assert.equal(getBackNavigationDelta(trail), -1)
  trail = updateNavigationTrail(trail, a, 'POP')
  assert.equal(trail.index, 0)
  assert.equal(getBackNavigationDelta(trail), null)
})

test('direct URL entry uses its configured fallback', () => {
  const trail = startAt(entry('detail', '/events/42'))
  const destination = getBackNavigationDestination(trail, '/events')

  assert.deepEqual(destination, {
    to: '/events',
    fromHistory: false,
  })
  assert.deepEqual(getBackNavigationCommand(trail, '/events'), {
    type: 'REPLACE',
    destination,
  })
  assert.equal(getBackNavigationDelta(trail), null)
})

test('internal destinations preserve query, hash, and location state', () => {
  const search = entry(
    'search',
    '/search',
    '?q=music&page=3',
    '#results',
    { source: 'header' },
  )
  let trail = startAt(search)
  trail = updateNavigationTrail(
    trail,
    entry('profile', '/users/alex'),
    'PUSH',
  )

  assert.deepEqual(
    getBackNavigationDestination(trail, '/home'),
    {
      to: {
        pathname: '/search',
        search: '?q=music&page=3',
        hash: '#results',
      },
      state: { source: 'header' },
      fromHistory: true,
    },
  )
})

test('POP and Forward move the tracked cursor without dropping entries', () => {
  const a = entry('a', '/home')
  const b = entry('b', '/events')
  const c = entry('c', '/hubs')
  let trail = startAt(a)
  trail = updateNavigationTrail(trail, b, 'PUSH')
  trail = updateNavigationTrail(trail, c, 'PUSH')

  trail = updateNavigationTrail(trail, b, 'POP')
  assert.equal(trail.index, 1)
  assert.equal(trail.entries.length, 3)

  trail = updateNavigationTrail(trail, c, 'POP')
  assert.equal(trail.index, 2)
  assert.equal(trail.entries.length, 3)
})

test('REPLACE updates the current entry without adding history', () => {
  const a = entry('a', '/home')
  const b = entry('b', '/login')
  let trail = startAt(a)
  trail = updateNavigationTrail(trail, b, 'PUSH')
  trail = updateNavigationTrail(
    trail,
    entry('b-replaced', '/events'),
    'REPLACE',
  )

  assert.equal(trail.entries.length, 2)
  assert.equal(trail.index, 1)
  assert.equal(trail.entries[1].pathname, '/events')
  assert.equal(getBackNavigationDelta(trail), -1)
})

test('same-location entries are skipped using the matching history delta', () => {
  const a = entry('a', '/home')
  const b1 = entry('b1', '/events')
  const b2 = entry('b2', '/events')
  const c = entry('c', '/events/42')
  let trail = startAt(a)
  trail = updateNavigationTrail(trail, b1, 'PUSH')
  trail = updateNavigationTrail(trail, b2, 'PUSH')
  trail = updateNavigationTrail(trail, c, 'PUSH')

  assert.equal(getBackNavigationDelta(trail), -1)
  trail = updateNavigationTrail(trail, b2, 'POP')
  assert.equal(getBackNavigationDelta(trail), -2)
  assert.deepEqual(
    getBackNavigationDestination(trail, '/home').to,
    { pathname: '/home', search: '', hash: '' },
  )
})

test('refresh restores only a matching trail and current location', () => {
  const a = entry('a', '/events', '?category=music')
  const b = entry('b', '/events/42')
  const storedTrail = {
    entries: [a, b],
    index: 1,
  }

  assert.deepEqual(
    createInitialNavigationTrail(b, storedTrail, 'reload'),
    storedTrail,
  )
  assert.deepEqual(
    createInitialNavigationTrail(b, storedTrail, 'navigate'),
    { entries: [b], index: 0 },
  )
  assert.deepEqual(
    createInitialNavigationTrail(
      entry('different-key', '/events/42'),
      storedTrail,
      'reload',
    ),
    { entries: [entry('different-key', '/events/42')], index: 0 },
  )
  assert.deepEqual(
    createInitialNavigationTrail(
      entry('b', '/events/42', '?different=yes'),
      storedTrail,
      'reload',
    ),
    { entries: [entry('b', '/events/42', '?different=yes')], index: 0 },
  )
})

test('malformed and oversized stored trails are rejected', () => {
  assert.equal(parseNavigationTrail({ entries: [], index: 0 }), null)
  assert.equal(
    parseNavigationTrail({
      entries: [entry('a', '/home')],
      index: 1,
    }),
    null,
  )
  assert.equal(
    parseNavigationTrail({
      entries: [entry('a', 'https://example.com')],
      index: 0,
    }),
    null,
  )

  let trail = startAt(entry('0', '/home'))
  for (let index = 1; index < 60; index += 1) {
    trail = updateNavigationTrail(
      trail,
      entry(String(index), `/page/${index}`),
      'PUSH',
    )
  }
  assert.equal(trail.entries.length, 50)
  assert.equal(trail.index, 49)
})

test('external or relative fallback paths are rejected', () => {
  const trail = startAt(entry('direct', '/events/42'))

  assert.throws(
    () => getBackNavigationDestination(trail, 'https://example.com'),
    /absolute internal paths/,
  )
  assert.throws(
    () => getBackNavigationCommand(trail, 'https://example.com'),
    /absolute internal paths/,
  )
  assert.throws(
    () => getBackNavigationDestination(trail, '//example.com'),
    /absolute internal paths/,
  )
  assert.throws(
    () => getBackNavigationDestination(trail, { pathname: '/\\example.com' }),
    /absolute internal paths/,
  )
})

test('fallback destination is returned when there is no internal history', () => {
  const trail = startAt(entry('direct', '/hubs/9'))

  assert.deepEqual(
    getBackNavigationDestination(trail, {
      pathname: '/hubs',
      search: '?sort=active',
    }),
    {
      to: {
        pathname: '/hubs',
        search: '?sort=active',
      },
      fromHistory: false,
    },
  )
})
