import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getRouteBackFallback } from './routeBackFallback.ts'

test('uses the configured authentication and profile fallbacks', () => {
  assert.equal(getRouteBackFallback('/', null, false), '/login')
  assert.equal(getRouteBackFallback('/login', null, false), '/')
  assert.equal(getRouteBackFallback('/signup', null, false), '/')
  assert.equal(getRouteBackFallback('/verify-signup', null, false), '/signup')
  assert.equal(getRouteBackFallback('/forgot-password', null, false), '/login')
  assert.equal(
    getRouteBackFallback('/reset-password', null, false),
    '/forgot-password',
  )
  assert.equal(getRouteBackFallback('/users/alex', null, true), '/home')
  assert.equal(getRouteBackFallback('/users/alex', null, false), '/')
  assert.equal(getRouteBackFallback('/complete-profile', null, true), '/home')
  assert.equal(getRouteBackFallback('/edit-profile', null, true), '/profile')
})

test('uses the home fallback for primary listings and creation pages', () => {
  for (const pathname of [
    '/settings',
    '/saved',
    '/events',
    '/notifications',
    '/handshakes',
    '/search',
    '/clubs',
    '/hubs',
    '/profile',
    '/create',
    '/create/vibe',
    '/create/moment',
  ]) {
    assert.equal(getRouteBackFallback(pathname, null, true), '/home')
  }
})

test('uses route-specific fallbacks for events and Clubs', () => {
  assert.equal(getRouteBackFallback('/events', null, true), '/home')
  assert.equal(getRouteBackFallback('/events/event-42', null, true), '/events')
  assert.equal(
    getRouteBackFallback('/staff/events/moderation', null, true),
    '/events',
  )
  assert.equal(
    getRouteBackFallback('/clubs/applications', null, true),
    '/clubs',
  )
  assert.equal(getRouteBackFallback('/clubs/club-9', null, true), '/clubs')
  assert.equal(
    getRouteBackFallback('/clubs/club%209/events/create', null, true),
    '/clubs/club%209',
  )
  assert.equal(getRouteBackFallback('/hubs/apply', null, true), '/clubs')
  assert.equal(
    getRouteBackFallback('/hubs/applications', null, true),
    '/clubs',
  )
  assert.equal(
    getRouteBackFallback('/staff/hubs/review', null, true),
    '/clubs',
  )
  assert.equal(getRouteBackFallback('/hubs/hub-9', null, true), '/clubs')
  assert.equal(
    getRouteBackFallback('/hubs/hub%209/events/create', null, true),
    '/clubs/hub%209',
  )
})

test('uses only safe internal returnTo values for delete routes', () => {
  assert.equal(
    getRouteBackFallback(
      '/delete/vibe/123',
      { returnTo: '/events?category=music#upcoming' },
      true,
    ),
    '/events?category=music#upcoming',
  )
  assert.equal(
    getRouteBackFallback('/delete/vibe/123', { returnTo: '//example.com' }, true),
    '/home',
  )
  assert.equal(
    getRouteBackFallback(
      '/delete/vibe/123',
      { returnTo: 'https://example.com' },
      true,
    ),
    '/home',
  )
  assert.equal(getRouteBackFallback('/delete/vibe/123', null, true), '/home')
})
