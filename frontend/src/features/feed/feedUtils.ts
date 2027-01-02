import type { FeedEntry } from '../../services/feedApi'

export const FEED_PULL_REFRESH_THRESHOLD = 72
export const FEED_PULL_REFRESH_MAX_DISTANCE = 56

export function createFeedRequestGate() {
  let requestInProgress = false

  return {
    tryStart() {
      if (requestInProgress) return false
      requestInProgress = true
      return true
    },
    finish() {
      requestInProgress = false
    },
  }
}

export function getFeedPullDistance(
  deltaX: number,
  deltaY: number,
): number | null {
  if (
    deltaY <= 0 ||
    (Math.abs(deltaX) > 12 && Math.abs(deltaX) > deltaY)
  ) {
    return null
  }

  return Math.min(FEED_PULL_REFRESH_MAX_DISTANCE, deltaY * 0.65)
}

export function shouldRefreshFeedPull(deltaY: number): boolean {
  return deltaY >= FEED_PULL_REFRESH_THRESHOLD
}

export function mergeFeedEntries(
  previous: FeedEntry[],
  incoming: FeedEntry[],
  append: boolean,
): FeedEntry[] {
  const entries = append ? [...previous, ...incoming] : incoming
  return Array.from(
    new Map(
      entries.map((entry) => [
        `${entry.content_type}:${entry.id}`,
        entry,
      ]),
    ).values(),
  )
}
