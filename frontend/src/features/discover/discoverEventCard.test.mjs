import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

import { getMapModeEventSelectionHandler } from './discoverUtils.ts'

let vite
let EventCard

before(async () => {
  vite = await createServer({
    configFile: 'vite.config.ts',
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  const module = await vite.ssrLoadModule(
    '/src/features/events/components/EventCard.tsx',
  )
  EventCard = module.default
})

after(async () => {
  await vite?.close()
})

const event = {
  id: 'event-42',
  title: 'Test event',
  starts_at: null,
  ends_at: null,
  cover_image_url: '',
  status: 'published',
  category: 'technical',
  format: 'offline',
  venue_name: 'Main auditorium',
  city: 'Lucknow',
  organiser_type: 'external',
  organising_hub_logo: null,
  organising_user_profile_picture: null,
  organising_hub_name: null,
  organising_user_username: null,
  external_organiser_name: 'Test organiser',
  is_registered: false,
}

function renderCard(view, props = {}) {
  const onSelect = () => {}
  const selectionHandler = getMapModeEventSelectionHandler(view, onSelect)
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(EventCard, {
        event,
        compact: true,
        onSelect: selectionHandler,
        ...props,
      }),
    ),
  )
}

test('Map mode renders the existing event-selection action', () => {
  const markup = renderCard('map')

  assert.match(markup, /<button[^>]*aria-label="View Test event"/)
  assert.doesNotMatch(markup, /href="\/events\/event-42"/)
})

test('List mode renders the canonical event-detail link', () => {
  const markup = renderCard('list')

  assert.match(markup, /href="\/events\/event-42"/)
  assert.match(markup, /aria-label="View Test event"/)
})

test('List-mode card controls remain separate from event navigation', () => {
  const markup = renderCard('list', {
    showRegistration: true,
    isAuthenticated: true,
    onToggleRegistration: () => {},
  })
  const detailLinkEnd = markup.indexOf(
    '</a>',
    markup.indexOf('href="/events/event-42"'),
  )
  const registrationButtonStart = markup.indexOf(
    '<button class="event-registration-action"',
  )

  assert.notEqual(detailLinkEnd, -1)
  assert.notEqual(registrationButtonStart, -1)
  assert.ok(detailLinkEnd < registrationButtonStart)
})
