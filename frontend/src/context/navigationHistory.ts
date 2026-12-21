import type { To } from 'react-router-dom'

export interface NavigationEntry {
  key: string
  pathname: string
  search: string
  hash: string
  state: unknown
}

export interface NavigationTrail {
  entries: NavigationEntry[]
  index: number
}

export interface BackNavigationDestination {
  to: To
  state?: unknown
  fromHistory: boolean
}

export type BackNavigationCommand =
  | { type: 'POP'; delta: number }
  | { type: 'REPLACE'; destination: BackNavigationDestination }

export type NavigationType = 'PUSH' | 'POP' | 'REPLACE'

const MAX_TRAIL_LENGTH = 50

function hasValidPathname(pathname: unknown): pathname is string {
  return (
    typeof pathname === 'string' &&
    pathname.startsWith('/') &&
    !pathname.startsWith('//') &&
    !pathname.includes('\\')
  )
}

function isNavigationEntry(value: unknown): value is NavigationEntry {
  if (!value || typeof value !== 'object') return false

  const entry = value as Record<string, unknown>
  return (
    typeof entry.key === 'string' &&
    hasValidPathname(entry.pathname) &&
    typeof entry.search === 'string' &&
    typeof entry.hash === 'string'
  )
}

export function parseNavigationTrail(value: unknown): NavigationTrail | null {
  if (!value || typeof value !== 'object') return null

  const trail = value as Record<string, unknown>
  if (
    !Array.isArray(trail.entries) ||
    trail.entries.length === 0 ||
    trail.entries.length > MAX_TRAIL_LENGTH ||
    !trail.entries.every(isNavigationEntry) ||
    !Number.isInteger(trail.index) ||
    (trail.index as number) < 0 ||
    (trail.index as number) >= trail.entries.length
  ) {
    return null
  }

  return {
    entries: trail.entries,
    index: trail.index as number,
  }
}

function isSameLocation(first: NavigationEntry, second: NavigationEntry) {
  return (
    first.key === second.key &&
    first.pathname === second.pathname &&
    first.search === second.search &&
    first.hash === second.hash
  )
}

export function createInitialNavigationTrail(
  currentEntry: NavigationEntry,
  storedTrailValue: unknown,
  navigationType: string | undefined,
): NavigationTrail {
  const storedTrail =
    navigationType === 'reload'
      ? parseNavigationTrail(storedTrailValue)
      : null
  const storedCurrentEntry = storedTrail?.entries[storedTrail.index]

  if (
    storedTrail &&
    storedCurrentEntry &&
    isSameLocation(storedCurrentEntry, currentEntry)
  ) {
    const entries = [...storedTrail.entries]
    entries[storedTrail.index] = currentEntry
    return { entries, index: storedTrail.index }
  }

  return { entries: [currentEntry], index: 0 }
}

export function updateNavigationTrail(
  trail: NavigationTrail,
  currentEntry: NavigationEntry,
  navigationType: NavigationType,
): NavigationTrail {
  if (navigationType === 'PUSH') {
    const entries = [
      ...trail.entries.slice(0, trail.index + 1),
      currentEntry,
    ]
    const overflow = Math.max(0, entries.length - MAX_TRAIL_LENGTH)

    return {
      entries: entries.slice(overflow),
      index: entries.length - 1 - overflow,
    }
  }

  if (navigationType === 'REPLACE') {
    const entries = [...trail.entries]
    entries[trail.index] = currentEntry
    return { entries, index: trail.index }
  }

  const existingIndex = trail.entries.findIndex(
    (entry) =>
      entry.key === currentEntry.key &&
      entry.pathname === currentEntry.pathname &&
      entry.search === currentEntry.search &&
      entry.hash === currentEntry.hash,
  )

  if (existingIndex < 0) {
    return { entries: [currentEntry], index: 0 }
  }

  return { ...trail, index: existingIndex }
}

function findPreviousMeaningfulIndex(trail: NavigationTrail) {
  const currentEntry = trail.entries[trail.index]
  if (!currentEntry) return -1

  for (let index = trail.index - 1; index >= 0; index -= 1) {
    const entry = trail.entries[index]
    if (
      entry &&
      (entry.pathname !== currentEntry.pathname ||
        entry.search !== currentEntry.search ||
        entry.hash !== currentEntry.hash)
    ) {
      return index
    }
  }

  return -1
}

export function getBackNavigationDelta(trail: NavigationTrail) {
  const previousIndex = findPreviousMeaningfulIndex(trail)
  return previousIndex < 0 ? null : previousIndex - trail.index
}

export function assertInternalFallback(fallbackTo: To) {
  const pathname =
    typeof fallbackTo === 'string'
      ? fallbackTo.split(/[?#]/, 1)[0]
      : fallbackTo.pathname

  if (!pathname || !hasValidPathname(pathname)) {
    throw new Error('BYB navigation fallbacks must be absolute internal paths.')
  }
}

export function getBackNavigationDestination(
  trail: NavigationTrail,
  fallbackTo: To,
): BackNavigationDestination {
  assertInternalFallback(fallbackTo)

  const previousIndex = findPreviousMeaningfulIndex(trail)
  const previousEntry =
    previousIndex >= 0 ? trail.entries[previousIndex] : undefined

  if (previousEntry) {
    return {
      to: {
        pathname: previousEntry.pathname,
        search: previousEntry.search,
        hash: previousEntry.hash,
      },
      state: previousEntry.state,
      fromHistory: true,
    }
  }

  return { to: fallbackTo, fromHistory: false }
}

export function getBackNavigationCommand(
  trail: NavigationTrail,
  fallbackTo: To,
): BackNavigationCommand {
  const destination = getBackNavigationDestination(trail, fallbackTo)
  const delta = getBackNavigationDelta(trail)

  if (destination.fromHistory && delta !== null) {
    return { type: 'POP', delta }
  }

  return { type: 'REPLACE', destination }
}
