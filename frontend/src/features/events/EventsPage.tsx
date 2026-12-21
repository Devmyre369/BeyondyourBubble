
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import { eventsApi } from '../../services/eventsApi'
import type {
  Event,
  EventCategory,
  EventFormat,
} from '../../services/eventsApi'
import {
  getEventsListingRestorePages,
  readEventsListingSnapshot,
  saveEventsListingSnapshot,
  shouldRestoreEventsListingSnapshot,
  type EventsListingLocation,
} from './eventsListingState'
import EventCard from './components/EventCard'
import './events.css'

const categories: { value: EventCategory; label: string }[] = [
  { value: 'technical', label: 'Technical' },
  { value: 'cultural', label: 'Cultural' },
  { value: 'academic', label: 'Academic' },
  { value: 'sports', label: 'Sports' },
  { value: 'business', label: 'Business & Entrepreneurship' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'social', label: 'Social & Community' },
  { value: 'political', label: 'Political & Public Affairs' },
  { value: 'workshop', label: 'Workshop & Seminar' },
  { value: 'other', label: 'Other' },
]

const visitedEventsEntryKeys = new Set<string>()
const inFlightEventPageRequests = new Map<
  string,
  ReturnType<typeof eventsApi.getEvents>
>()

function getEventsPage(
  params: Parameters<typeof eventsApi.getEvents>[0],
) {
  const key = JSON.stringify(params)
  const existingRequest = inFlightEventPageRequests.get(key)
  if (existingRequest) return existingRequest

  const request = eventsApi.getEvents(params)
  inFlightEventPageRequests.set(key, request)
  void request.then(
    () => {
      if (inFlightEventPageRequests.get(key) === request) {
        inFlightEventPageRequests.delete(key)
      }
    },
    () => {
      if (inFlightEventPageRequests.get(key) === request) {
        inFlightEventPageRequests.delete(key)
      }
    },
  )
  return request
}

function getDocumentNavigationType() {
  const navigation = performance.getEntriesByType(
    'navigation',
  )[0] as PerformanceNavigationTiming | undefined

  return navigation?.type
}

export default function EventsPage() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const canRestoreSnapshot = shouldRestoreEventsListingSnapshot(
    navigationType,
    getDocumentNavigationType(),
    visitedEventsEntryKeys.has(location.key),
  )

  useEffect(() => {
    visitedEventsEntryKeys.add(location.key)
  }, [location.key])

  const listingLocation: EventsListingLocation = {
    key: location.key,
    pathname: location.pathname,
    search: location.search,
    hash: location.hash,
  }

  return (
    <EventsListing
      key={location.key}
      location={listingLocation}
      restoreSnapshot={canRestoreSnapshot}
    />
  )
}

function EventsListing({
  location,
  restoreSnapshot,
}: {
  location: EventsListingLocation
  restoreSnapshot: boolean
}) {
  const [storage] = useState<Storage | null>(() => {
    if (typeof window === 'undefined') return null

    try {
      return window.sessionStorage
    } catch (error) {
      console.warn('Unable to access BYB Events listing state:', error)
      return null
    }
  })
  const [initialSnapshot] = useState(() =>
    storage && restoreSnapshot
      ? readEventsListingSnapshot(location, storage)
      : null,
  )
  const [events, setEvents] = useState<Event[]>([])
  const [search, setSearch] = useState(
    initialSnapshot?.filters.search ?? '',
  )
  const [debouncedSearch, setDebouncedSearch] = useState(
    initialSnapshot?.filters.search.trim() ?? '',
  )
  const [category, setCategory] = useState(
    initialSnapshot?.filters.category ?? '',
  )
  const [city, setCity] = useState(initialSnapshot?.filters.city ?? '')
  const [format, setFormat] = useState(
    initialSnapshot?.filters.format ?? '',
  )
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [count, setCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [nextPage, setNextPage] = useState(2)
  const [retry, setRetry] = useState(0)
  const [loadedPage, setLoadedPage] = useState(0)
  const [isRestoring, setIsRestoring] = useState(
    Boolean(initialSnapshot),
  )
  const [scrollRestoreY, setScrollRestoreY] = useState<number | null>(null)

  const requestVersion = useRef(0)
  const loadingMoreRef = useRef(false)
  const isRestoringRef = useRef(Boolean(initialSnapshot))
  const restorePageCountRef = useRef(
    initialSnapshot?.loadedPage ?? 1,
  )
  const pendingRestoreScrollRef = useRef<number | null>(
    initialSnapshot?.scrollY ?? null,
  )
  const pendingRestorePageRef = useRef<number | null>(
    initialSnapshot
      ? Math.max(1, initialSnapshot.loadedPage)
      : null,
  )
  const scrollRestorationActiveRef = useRef(false)
  const scrollYRef = useRef(
    initialSnapshot?.scrollY ??
      (typeof window === 'undefined' ? 0 : window.scrollY),
  )
  const scrollTimerRef = useRef<number | null>(null)
  const latestSnapshotRef = useRef({
    filters: { search, category, city, format },
    loadedPage,
  })

  const persistSnapshot = useCallback(
    (scrollY = scrollYRef.current) => {
      if (!storage) return

      const current = latestSnapshotRef.current
      saveEventsListingSnapshot(
        {
          version: 1,
          locationKey: location.key,
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
          filters: current.filters,
          loadedPage: current.loadedPage,
          scrollY,
          savedAt: Date.now(),
        },
        storage,
      )
    },
    [
      location.hash,
      location.key,
      location.pathname,
      location.search,
      storage,
    ],
  )

  useLayoutEffect(() => {
    latestSnapshotRef.current = {
      filters: { search, category, city, format },
      loadedPage,
    }
  }, [category, city, format, loadedPage, search])

  useEffect(() => {
    if (
      isRestoring ||
      pendingRestoreScrollRef.current !== null ||
      scrollRestorationActiveRef.current
    ) {
      return
    }

    persistSnapshot()
  }, [
    category,
    city,
    format,
    isRestoring,
    loadedPage,
    persistSnapshot,
    search,
  ])

  // Debounce search input to avoid sending a request for every keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
    }, 350)

    return () => window.clearTimeout(timer)
  }, [search])

  // Fetch events whenever a discovery filter changes.
  useEffect(() => {
    let active = true
    const requestId = ++requestVersion.current
    loadingMoreRef.current = false

    async function fetchEvents() {
      setLoading(true)
      setError('')
      setLoadingMore(false)

      const restoredEvents: Event[] = []
      let responseCount = 0
      let lastLoadedPage = 0
      let responseHasMore = false

      try {
        const pagesToRestore = isRestoringRef.current
          ? getEventsListingRestorePages(restorePageCountRef.current)
          : [1]

        for (const page of pagesToRestore) {
          const response = await getEventsPage({
            search: debouncedSearch || undefined,
            category: (category || undefined) as EventCategory | undefined,
            city: city.trim() || undefined,
            format: (format || undefined) as EventFormat | undefined,
            page,
          })

          if (!active || requestId !== requestVersion.current) return

          const results = Array.isArray(response?.results)
            ? response.results
            : []

          restoredEvents.push(...results)
          if (page === 1) {
            responseCount = Number(response?.count) || results.length
          }
          lastLoadedPage = page
          responseHasMore = Boolean(response?.next)
          if (!responseHasMore) break
        }

        if (!active || requestId !== requestVersion.current) return

        setEvents(restoredEvents)
        setCount(responseCount)
        setHasMore(responseHasMore)
        setNextPage(lastLoadedPage + 1)
        setLoadedPage(lastLoadedPage)

        if (pendingRestoreScrollRef.current !== null) {
          const reachedRestoreTarget =
            lastLoadedPage >= (pendingRestorePageRef.current ?? 1)
          if (reachedRestoreTarget || !responseHasMore) {
            const restoreY = pendingRestoreScrollRef.current
            pendingRestoreScrollRef.current = null
            pendingRestorePageRef.current = null
            isRestoringRef.current = false
            scrollRestorationActiveRef.current = true
            setIsRestoring(false)
            setScrollRestoreY(restoreY)
          }
        } else {
          isRestoringRef.current = false
          setIsRestoring(false)
        }
      } catch {
        if (!active || requestId !== requestVersion.current) return

        const restorationFailed =
          pendingRestoreScrollRef.current !== null
        setEvents(restorationFailed ? restoredEvents : [])
        setLoadedPage(lastLoadedPage)
        setNextPage(lastLoadedPage + 1)
        setHasMore(responseHasMore)
        if (restorationFailed) {
          setCount(responseCount)
          setError(
            'We could not restore all previously loaded events. Please try again.',
          )
        } else {
          setCount(0)
          setError(
            'We could not load events. Please check your connection and try again.',
          )
        }
        isRestoringRef.current = false
        setIsRestoring(false)
      } finally {
        if (active && requestId === requestVersion.current) {
          setLoading(false)
        }
      }
    }

    fetchEvents()

    return () => {
      active = false
      if (requestVersion.current === requestId) {
        requestVersion.current += 1
      }
    }
  }, [
    category,
    city,
    debouncedSearch,
    format,
    retry,
  ])

  async function loadMoreEvents() {
    if (loadingMoreRef.current || loading || !hasMore) return

    const requestId = requestVersion.current
    const page = nextPage

    loadingMoreRef.current = true
    setLoadingMore(true)
    setError('')

    try {
      const response = await getEventsPage({
        search: debouncedSearch || undefined,
        category: (category || undefined) as EventCategory | undefined,
        city: city.trim() || undefined,
        format: (format || undefined) as EventFormat | undefined,
        page,
      })

      if (requestId !== requestVersion.current) return

      const results = Array.isArray(response?.results)
        ? response.results
        : []

      setEvents((previous) => [
        ...(Array.isArray(previous) ? previous : []),
        ...results,
      ])
      const hasNextPage = Boolean(response?.next)
      setHasMore(hasNextPage)
      setNextPage(page + 1)
      setLoadedPage(page)

      if (pendingRestoreScrollRef.current !== null) {
        const reachedRestoreTarget =
          page >= (pendingRestorePageRef.current ?? 1)
        if (reachedRestoreTarget || !hasNextPage) {
          const restoreY = pendingRestoreScrollRef.current
          pendingRestoreScrollRef.current = null
          pendingRestorePageRef.current = null
          scrollRestorationActiveRef.current = true
          setScrollRestoreY(restoreY)
        }
      }
    } catch {
      if (requestId === requestVersion.current) {
        setError('Could not load more events. Please try again.')
      }
    } finally {
      if (requestId === requestVersion.current) {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }

  function prepareForFilterChange() {
    requestVersion.current += 1
    loadingMoreRef.current = false
    isRestoringRef.current = false
    pendingRestoreScrollRef.current = null
    pendingRestorePageRef.current = null
    scrollRestorationActiveRef.current = false
    scrollYRef.current =
      typeof window === 'undefined' ? 0 : window.scrollY
    setIsRestoring(false)
    setScrollRestoreY(null)
    restorePageCountRef.current = 1
    setLoadedPage(0)
  }

  function handleSearchChange(value: string) {
    if (value !== search) prepareForFilterChange()
    setSearch(value)
  }

  function handleCategoryChange(value: string) {
    if (value !== category) prepareForFilterChange()
    setCategory(value)
  }

  function handleFormatChange(value: string) {
    if (value !== format) prepareForFilterChange()
    setFormat(value)
  }

  function handleCityChange(value: string) {
    if (value !== city) prepareForFilterChange()
    setCity(value)
  }

  function clearFilters() {
    prepareForFilterChange()
    setSearch('')
    setDebouncedSearch('')
    setCategory('')
    setCity('')
    setFormat('')
  }

  useEffect(() => {
    function flushSnapshot() {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current)
        scrollTimerRef.current = null
      }
      if (
        isRestoringRef.current ||
        pendingRestoreScrollRef.current !== null ||
        scrollRestorationActiveRef.current
      ) {
        return
      }
      persistSnapshot(scrollYRef.current)
    }

    function handleScroll() {
      if (
        isRestoringRef.current ||
        pendingRestoreScrollRef.current !== null ||
        scrollRestorationActiveRef.current
      ) {
        return
      }

      scrollYRef.current = window.scrollY
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current)
      }
      scrollTimerRef.current = window.setTimeout(
        flushSnapshot,
        150,
      )
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('pagehide', flushSnapshot)

    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('pagehide', flushSnapshot)
      flushSnapshot()
    }
  }, [persistSnapshot])

  useLayoutEffect(() => {
    if (scrollRestoreY === null || loading) return

    let firstFrame = 0
    let secondFrame = 0
    firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.scrollTo({
          top: scrollRestoreY,
          left: 0,
          behavior: 'instant',
        })
        scrollYRef.current = scrollRestoreY
        scrollRestorationActiveRef.current = false
        persistSnapshot(scrollRestoreY)
        setScrollRestoreY(null)
      })
    })

    return () => {
      window.cancelAnimationFrame(firstFrame)
      window.cancelAnimationFrame(secondFrame)
    }
  }, [events.length, loading, persistSnapshot, scrollRestoreY])

  const hasActiveFilters = Boolean(
    search || category || city || format,
  )

  return (
    <div className="events-page">
      <header className="events-page-header">
        <span className="events-eyebrow">YOUR COMMUNITY, IN PERSON</span>
        <h1>Discover Events</h1>
        <p>
          Find new ways to connect, discover experiences, and explore
          what is happening beyond your bubble.
        </p>
      </header>

      <div className="events-discovery-tools">
        <section
          className="events-tool-panel"
          aria-labelledby="events-search-title"
        >
          <h2 id="events-search-title">Search events</h2>
          <input
            className="events-search-input"
            type="search"
            id="events-search"
            name="search"
            aria-label="Search events"
            placeholder="Search by event name or description..."
            value={search}
            onChange={(event) => handleSearchChange(event.target.value)}
          />
        </section>

        <section
          className="events-tool-panel"
          aria-labelledby="events-filters-title"
        >
          <h2 id="events-filters-title">Filter events</h2>

          <div className="events-filter-controls">
            <select
              className="events-filter-select"
              id="events-category"
              name="category"
              aria-label="Filter by category"
              value={category}
              onChange={(event) =>
                handleCategoryChange(event.target.value)
              }
            >
              <option value="">All categories</option>
              {categories.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              className="events-filter-select"
              id="events-format"
              name="format"
              aria-label="Filter by event format"
              value={format}
              onChange={(event) => handleFormatChange(event.target.value)}
            >
              <option value="">All formats</option>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>

            <input
              className="events-filter-input"
              type="text"
              id="events-city"
              name="city"
              aria-label="Filter by city"
              placeholder="Enter city"
              value={city}
              onChange={(event) => handleCityChange(event.target.value)}
            />
          </div>

          {hasActiveFilters && (
            <button
              className="events-clear-filters"
              type="button"
              onClick={clearFilters}
            >
              Clear filters
            </button>
          )}
        </section>
      </div>

      <section
        className="events-results"
        aria-labelledby="events-results-title"
      >
        <div className="events-results-heading">
          <div>
            <span className="events-eyebrow">
              FIND YOUR NEXT EXPERIENCE
            </span>
            <h2 id="events-results-title">Events to explore</h2>
            {!loading && (
              <p className="events-results-count">
                {count} {count === 1 ? 'event' : 'events'} found
              </p>
            )}
          </div>
        </div>

        <div className="events-results-content">
          {loading ? (
            <div className="events-state events-loading-state" role="status">
              <span
                className="events-loading-indicator"
                aria-hidden="true"
              />
              <p>Discovering events...</p>
            </div>
          ) : error && events.length === 0 ? (
            <div className="events-state events-error-state" role="alert">
              <h3>Events are temporarily unavailable</h3>
              <p>{error}</p>
              <button
                className="events-retry-button"
                type="button"
                onClick={() => setRetry((previous) => previous + 1)}
              >
                Try again
              </button>
            </div>
          ) : events.length === 0 ? (
            <div className="events-state events-empty-state" role="status">
              <svg
                className="events-empty-icon"
                viewBox="0 0 48 48"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="7"
                  y="11"
                  width="34"
                  height="30"
                  rx="6"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
                <path
                  d="M16 7v8M32 7v8M7 20h34"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M17 28h.01M24 28h.01M31 28h.01M17 34h.01M24 34h.01"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
              <h3>
                {hasActiveFilters
                  ? 'No events match your filters'
                  : 'No events to explore yet'}
              </h3>
              <p>
                {hasActiveFilters
                  ? 'Try changing your search or removing some filters.'
                  : 'Approved and published events will appear here.'}
              </p>
            </div>
          ) : (
            <>
              <div className="events-grid">
                {events.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>

              {error && (
                <p className="events-inline-error" role="alert">
                  {error}
                </p>
              )}

              {hasMore && (
                <div className="events-load-more">
                  <button
                    className="events-load-more-button"
                    type="button"
                    onClick={loadMoreEvents}
                    disabled={loadingMore}
                  >
                    {loadingMore ? 'Loading...' : 'Load more events'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  )
}
