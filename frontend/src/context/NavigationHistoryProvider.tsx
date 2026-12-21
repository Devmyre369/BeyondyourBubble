import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  useLocation,
  useNavigate,
  useNavigationType,
  type Location,
  type To,
} from 'react-router-dom'
import { NavigationHistoryContext } from './NavigationHistoryContext'
import {
  createInitialNavigationTrail,
  getBackNavigationCommand,
  getBackNavigationDestination,
  updateNavigationTrail,
  type BackNavigationDestination,
  type NavigationEntry,
  type NavigationTrail,
} from './navigationHistory'

const STORAGE_KEY = 'byb:navigation-history:v1'

function getEntry(location: Location): NavigationEntry {
  return {
    key: location.key,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
    state: location.state,
  }
}

function isSameLocation(
  first: NavigationEntry,
  second: NavigationEntry,
) {
  return (
    first.key === second.key &&
    first.pathname === second.pathname &&
    first.search === second.search &&
    first.hash === second.hash
  )
}

function readStoredTrail(): unknown {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    if (!stored) return null

    return JSON.parse(stored) as unknown
  } catch (error) {
    console.warn('Unable to restore BYB navigation history:', error)
    return null
  }
}

function persistTrail(trail: NavigationTrail) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trail))
  } catch (error) {
    console.warn('Unable to save BYB navigation history:', error)
  }
}

function getDocumentNavigationType() {
  const navigation = performance.getEntriesByType(
    'navigation',
  )[0] as PerformanceNavigationTiming | undefined

  return navigation?.type
}

export function NavigationHistoryProvider({
  children,
}: {
  children: ReactNode
}) {
  const location = useLocation()
  const navigationType = useNavigationType()
  const navigate = useNavigate()
  const [trail, setTrail] = useState(() => {
    const documentNavigationType = getDocumentNavigationType()
    return createInitialNavigationTrail(
      getEntry(location),
      documentNavigationType === 'reload' ? readStoredTrail() : null,
      documentNavigationType,
    )
  })
  const trailRef = useRef(trail)
  const lastLocationRef = useRef(getEntry(location))

  useEffect(() => {
    const currentEntry = getEntry(location)
    const lastEntry = lastLocationRef.current

    if (!isSameLocation(lastEntry, currentEntry)) {
      const nextTrail = updateNavigationTrail(
        trailRef.current,
        currentEntry,
        navigationType,
      )

      trailRef.current = nextTrail
      setTrail(nextTrail)
      lastLocationRef.current = currentEntry
      persistTrail(nextTrail)
      return
    }

    persistTrail(trailRef.current)
  }, [location, navigationType])

  const getBackDestination = useCallback(
    (fallbackTo: To): BackNavigationDestination =>
      getBackNavigationDestination(trail, fallbackTo),
    [trail],
  )

  const goBack = useCallback(
    (fallbackTo: To) => {
      const command = getBackNavigationCommand(trailRef.current, fallbackTo)

      if (command.type === 'POP') {
        navigate(command.delta)
        return
      }

      navigate(command.destination.to, {
        replace: true,
        state: command.destination.state,
      })
    },
    [navigate],
  )

  const value = useMemo(
    () => ({ getBackDestination, goBack }),
    [getBackDestination, goBack],
  )

  return (
    <NavigationHistoryContext.Provider value={value}>
      {children}
    </NavigationHistoryContext.Provider>
  )
}
