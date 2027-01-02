import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  createFeedRequestGate,
  getFeedPullDistance,
  mergeFeedEntries,
  shouldRefreshFeedPull,
} from './feedUtils.ts'

const entry = (id, contentType = 'vibe') => ({
  id,
  content_type: contentType,
})

test('refreshes only after a deliberate downward pull crosses the threshold', () => {
  assert.equal(shouldRefreshFeedPull(71), false)
  assert.equal(shouldRefreshFeedPull(72), true)
  assert.equal(getFeedPullDistance(2, 40), 26)
  assert.equal(getFeedPullDistance(2, -20), null)
  assert.equal(getFeedPullDistance(40, 8), null)
})

test('replaces the first page and deduplicates pagination without changing order', () => {
  const existing = [entry('old'), entry('shared')]
  const refreshed = [entry('new'), entry('shared'), entry('new')]

  assert.deepEqual(
    mergeFeedEntries(existing, refreshed, false),
    [entry('new'), entry('shared')],
  )
  assert.deepEqual(
    mergeFeedEntries(existing, [entry('shared'), entry('later')], true),
    [entry('old'), entry('shared'), entry('later')],
  )
  assert.equal(
    mergeFeedEntries([entry('42', 'vibe')], [entry('42', 'moment')], true)
      .length,
    2,
  )
})

test('prevents simultaneous feed requests until the active request finishes', () => {
  const gate = createFeedRequestGate()

  assert.equal(gate.tryStart(), true)
  assert.equal(gate.tryStart(), false)
  gate.finish()
  assert.equal(gate.tryStart(), true)
})
