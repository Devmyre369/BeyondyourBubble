import type { To } from 'react-router-dom'

function getSafeReturnTo(locationState: unknown): string | undefined {
  if (
    typeof locationState !== 'object' ||
    locationState === null ||
    !('returnTo' in locationState)
  ) {
    return undefined
  }

  const returnTo = locationState.returnTo
  if (
    typeof returnTo !== 'string' ||
    !returnTo.startsWith('/') ||
    returnTo.startsWith('//') ||
    returnTo.includes('\\') ||
    returnTo.split('').some((character) => {
      const codePoint = character.charCodeAt(0)
      return codePoint < 0x20 || codePoint === 0x7f
    })
  ) {
    return undefined
  }

  try {
    return new URL(returnTo, 'https://byb.invalid').origin ===
      'https://byb.invalid'
      ? returnTo
      : undefined
  } catch {
    return undefined
  }
}

export function getRouteBackFallback(
  pathname: string,
  locationState: unknown,
  isAuthenticated: boolean,
): To {
  const path =
    pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  if (path === '/') return '/login'
  if (path === '/login' || path === '/signup') return '/'
  if (path === '/verify-signup') return '/signup'
  if (path === '/forgot-password') return '/login'
  if (path === '/reset-password') return '/forgot-password'
  if (path.startsWith('/users/')) return isAuthenticated ? '/home' : '/'
  if (path === '/complete-profile') return '/home'
  if (path === '/edit-profile') return '/profile'

  if (/^\/delete\/[^/]+\/[^/]+$/.test(path)) {
    return getSafeReturnTo(locationState) ?? '/home'
  }

  const clubEventCreateMatch =
    /^\/(?:clubs|hubs)\/([^/]+)\/events\/create$/.exec(path)
  if (clubEventCreateMatch) return `/clubs/${clubEventCreateMatch[1]}`

  if (path === '/staff/events/moderation' || /^\/events\/[^/]+$/.test(path)) {
    return '/events'
  }

  if (
    path === '/clubs/applications' ||
    path === '/hubs/apply' ||
    path === '/hubs/applications' ||
    path === '/staff/hubs/review' ||
    /^\/(?:clubs|hubs)\/[^/]+$/.test(path)
  ) {
    return '/clubs'
  }

  return '/home'
}
