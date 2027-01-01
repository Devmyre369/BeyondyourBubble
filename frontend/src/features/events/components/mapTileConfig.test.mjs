import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getMapTileConfig } from './mapTileConfig.ts'

test('uses configured production tiles and attribution', () => {
  assert.deepEqual(
    getMapTileConfig(
      'https://tiles.example.test/{z}/{x}/{y}.png',
      'Map data attribution',
      false,
    ),
    {
      url: 'https://tiles.example.test/{z}/{x}/{y}.png',
      attribution: 'Map data attribution',
    },
  )
})

test('does not fall back to public OSM tiles in production', () => {
  assert.equal(getMapTileConfig(undefined, undefined, false), null)
  assert.equal(
    getMapTileConfig('https://tiles.example.test/{z}/{x}/{y}.png', '', false),
    null,
  )
})

test('uses the public OSM fallback only for unconfigured development', () => {
  assert.deepEqual(
    getMapTileConfig(undefined, undefined, true),
    {
      url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      attribution: '&copy; OpenStreetMap contributors',
    },
  )
})
