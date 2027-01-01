export const MAP_ROUTE = '/map'
export const LEGACY_MAP_ROUTE = '/discover'
export const DISCOVER_ROUTE = '/explore'

export const primaryNavigationItems = [
  { label: 'Home', path: '/home', icon: 'home' },
  { label: 'Map', path: MAP_ROUTE, icon: 'map' },
  { label: 'Discover', path: DISCOVER_ROUTE, icon: 'discover' },
  { label: 'Events', path: '/events', icon: 'events' },
  { label: 'Clubs', path: '/clubs', icon: 'clubs' },
] as const

export function isMapRoute(pathname: string) {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  return (
    normalizedPath === MAP_ROUTE ||
    normalizedPath === LEGACY_MAP_ROUTE
  )
}
