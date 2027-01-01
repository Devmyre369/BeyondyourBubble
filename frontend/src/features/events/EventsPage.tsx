
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  useNavigate,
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
  EVENT_CATEGORIES,
  getInitialEventsListingFilters,
  getEventsListingRestorePages,
  readEventsListingSnapshot,
  saveEventsListingSnapshot,
  shouldRestoreEventsListingSnapshot,
  updateEventsListingLocation,
  type EventsListingLocation,
} from './eventsListingState'
import BackButton from '../../components/navigation/BackButton'
import EventCard from './components/EventCard'
import './events.css'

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

function getEventSections(events: Event[], now = Date.now()) {
  const happening: Event[] = []
  const upcoming: Event[] = []
  const ended: Event[] = []

  for (const event of events) {
    const startsAt = event.starts_at ? Date.parse(event.starts_at) : NaN
    const endsAt = event.ends_at ? Date.parse(event.ends_at) : NaN

    if (Number.isFinite(startsAt) && startsAt <= now && (!Number.isFinite(endsAt) || endsAt >= now)) {
      happening.push(event)
    } else if (Number.isFinite(endsAt) && endsAt < now) {
      ended.push(event)
    } else {
      upcoming.push(event)
    }
  }

  happening.sort((a, b) => Date.parse(b.starts_at ?? '') - Date.parse(a.starts_at ?? ''))
  upcoming.sort((a, b) => Date.parse(a.starts_at ?? '') - Date.parse(b.starts_at ?? ''))
  ended.sort((a, b) => Date.parse(b.ends_at ?? '') - Date.parse(a.ends_at ?? ''))

  return [
    { title: 'Happening', events: happening },
    { title: 'Scheduled', events: upcoming },
    { title: 'Ended', events: ended },
  ].filter((section) => section.events.length > 0)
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
    state: location.state,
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
  const navigate = useNavigate()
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
  const [initialFilters] = useState(() =>
    getInitialEventsListingFilters(
      location.search,
      initialSnapshot?.filters ?? null,
    ),
  )
  const [category, setCategory] = useState(initialFilters.category)
  const [format, setFormat] = useState(initialFilters.format)
  const [filtersOpen, setFiltersOpen] = useState(false)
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
    filters: { category, format },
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
      filters: { category, format },
      loadedPage,
    }
  }, [category, format, loadedPage])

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
    format,
    isRestoring,
    loadedPage,
    persistSnapshot,
  ])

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
            category: (category || undefined) as EventCategory | undefined,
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
        category: (category || undefined) as EventCategory | undefined,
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

  function updateFiltersInUrl(nextCategory: string, nextFormat: string) {
    const nextLocation = updateEventsListingLocation(location, {
      category: nextCategory,
      format: nextFormat,
    })
    if (nextLocation.search === location.search) return

    navigate(
      nextLocation,
      { state: location.state },
    )
  }

  function handleCategoryChange(value: string) {
    if (value !== category) prepareForFilterChange()
    setCategory(value)
    updateFiltersInUrl(value, format)
  }

  function handleFormatChange(value: string) {
    if (value !== format) prepareForFilterChange()
    setFormat(value)
    updateFiltersInUrl(category, value)
  }

  function clearFilters() {
    prepareForFilterChange()
    setCategory('')
    setFormat('')
    updateFiltersInUrl('', '')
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

  const hasActiveFilters = Boolean(category || format)
  const activeFilterCount = Number(Boolean(category)) + Number(Boolean(format))
  const selectedCategory = EVENT_CATEGORIES.find(
    (item) => item.value === category,
  )
  const requestedView = new URLSearchParams(location.search).get('view')
  const selectedView = ['happening', 'scheduled', 'ended'].includes(requestedView || '')
    ? requestedView
    : ''
  const eventSections = getEventSections(events)
  const visibleEventSections = selectedView
    ? eventSections.filter((section) => section.title.toLowerCase() === selectedView)
    : eventSections

  return (
    <div className="events-page">
      <header className="events-page-header">
        <div className="events-page-title-row">
          <BackButton fallbackTo="/home" />
          <h1>
            {selectedView
              ? `${selectedView[0].toUpperCase()}${selectedView.slice(1)} Events`
              : 'Events'}
          </h1>
        </div>
        <p>
          Find new ways to connect, discover experiences, and explore
          what is happening beyond your bubble.
        </p>
      </header>

      <section
        className="events-results"
        aria-labelledby="events-results-title"
      >
        <div className="events-results-heading">
          <div className="events-results-title-group">
            <h2 id="events-results-title">Events to explore</h2>
            {selectedCategory && (
              <span className="events-selected-category">
                {selectedCategory.navigationLabel}
              </span>
            )}
            {!loading && (
              <p className="events-results-count">
                {count} {count === 1 ? 'event' : 'events'} found
              </p>
            )}
          </div>

          <button
            className="events-filter-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="events-filter-panel"
            onClick={() => setFiltersOpen((previous) => !previous)}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 5h14M5.5 10h9M8 15h4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="events-filter-count">
                {activeFilterCount}
              </span>
            )}
            <svg
              className={`events-filter-chevron${filtersOpen ? ' is-open' : ''}`}
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m5 7.5 5 5 5-5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {filtersOpen && (
          <div
            className="events-filter-panel"
            id="events-filter-panel"
            aria-label="Event filters"
          >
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
                {EVENT_CATEGORIES.map((item) => (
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
          </div>
        )}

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
          ) : visibleEventSections.length === 0 ? (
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
                  : selectedView
                    ? `No ${selectedView} events right now`
                    : 'No events to explore yet'}
              </h3>
              <p>
                {hasActiveFilters
                  ? 'Try changing or removing some filters.'
                  : selectedView
                    ? 'Check another event section or come back later.'
                    : 'Approved and published events will appear here.'}
              </p>
            </div>
          ) : (
            <>
              {visibleEventSections.map((section) => (
                <section className="events-date-section" key={section.title} aria-label={`${section.title} events`}>
                  <h3 className="events-date-heading">{section.title}</h3>
                  <div className="events-grid events-list">
                    {section.events.map((event) => (
                      <EventCard key={event.id} event={event} compact />
                    ))}
                  </div>
                </section>
              ))}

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

