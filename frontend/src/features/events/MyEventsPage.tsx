
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Link, useLocation } from 'react-router-dom'

import { eventsApi } from '../../services/eventsApi'
import type { Event } from '../../services/eventsApi'
import BackButton from '../../components/navigation/BackButton'
import EventCard from './components/EventCard'
import './my-events.css'

type EventSection = {
  title: 'Happening' | 'Scheduled' | 'Ended'
  events: Event[]
}

type EventView = 'happening' | 'scheduled' | 'ended'

function getEventSections(
  events: Event[],
  now = Date.now(),
): EventSection[] {
  const happening: Event[] = []
  const scheduled: Event[] = []
  const ended: Event[] = []

  events.forEach((event) => {
    const startsAt = event.starts_at
      ? new Date(event.starts_at).getTime()
      : Number.NaN

    const endsAt = event.ends_at
      ? new Date(event.ends_at).getTime()
      : Number.NaN

    if (
      Number.isFinite(startsAt) &&
      startsAt <= now &&
      (!Number.isFinite(endsAt) || endsAt >= now)
    ) {
      happening.push(event)
    } else if (Number.isFinite(endsAt) && endsAt < now) {
      ended.push(event)
    } else {
      scheduled.push(event)
    }
  })

  happening.sort(
    (a, b) =>
      new Date(b.starts_at || 0).getTime() -
      new Date(a.starts_at || 0).getTime(),
  )

  scheduled.sort((a, b) => {
    const aStart = a.starts_at
      ? new Date(a.starts_at).getTime()
      : Number.POSITIVE_INFINITY

    const bStart = b.starts_at
      ? new Date(b.starts_at).getTime()
      : Number.POSITIVE_INFINITY

    return aStart - bStart
  })

  ended.sort(
    (a, b) =>
      new Date(b.ends_at || b.starts_at || 0).getTime() -
      new Date(a.ends_at || a.starts_at || 0).getTime(),
  )

  return ([
    { title: 'Happening', events: happening },
    { title: 'Scheduled', events: scheduled },
    { title: 'Ended', events: ended },
  ] satisfies EventSection[]).filter(
    (section) => section.events.length > 0,
  )
}

const eventViews: {
  value: EventView
  label: string
}[] = [
  { value: 'happening', label: 'Happening' },
  { value: 'scheduled', label: 'Coming' },
  { value: 'ended', label: 'Ended' },
]

function getSelectedView(search: string): EventView | '' {
  const requestedView = new URLSearchParams(search).get('view')

  return eventViews.some((view) => view.value === requestedView)
    ? (requestedView as EventView)
    : ''
}

export default function MyEventsPage() {
  const location = useLocation()

  const [events, setEvents] = useState<Event[]>([])
  const [count, setCount] = useState(0)
  const [nextPage, setNextPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  const requestVersion = useRef(0)
  const loadingMoreRef = useRef(false)

  const selectedView = getSelectedView(location.search)

  const fetchMyEvents = useCallback(async () => {
    const requestId = ++requestVersion.current

    loadingMoreRef.current = false
    setLoading(true)
    setLoadingMore(false)
    setError('')
    setEvents([])
    setCount(0)
    setNextPage(1)
    setHasMore(false)

    try {
      const response = await eventsApi.getMyRegisteredEvents(1)

      if (requestId !== requestVersion.current) return

      const results = Array.isArray(response?.results)
        ? response.results
        : []

      setEvents(results)
      setCount(Number(response?.count) || results.length)
      setHasMore(Boolean(response?.next))
      setNextPage(2)
    } catch {
      if (requestId !== requestVersion.current) return

      setError(
        'We could not load your events. Please check your connection and try again.',
      )
    } finally {
      if (requestId === requestVersion.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void fetchMyEvents()

    return () => {
      requestVersion.current += 1
      loadingMoreRef.current = false
    }
  }, [fetchMyEvents, retry])

  const loadMoreEvents = useCallback(async () => {
    if (
      loadingMoreRef.current ||
      loading ||
      !hasMore
    ) {
      return
    }

    const requestId = requestVersion.current
    const page = nextPage

    loadingMoreRef.current = true
    setLoadingMore(true)
    setError('')

    try {
      const response = await eventsApi.getMyRegisteredEvents(page)

      if (requestId !== requestVersion.current) return

      const results = Array.isArray(response?.results)
        ? response.results
        : []

      setEvents((previous) => {
        const existingIds = new Set(
          previous.map((event) => event.id),
        )

        const newEvents = results.filter(
          (event) => !existingIds.has(event.id),
        )

        return [...previous, ...newEvents]
      })

      setHasMore(Boolean(response?.next))
      setNextPage(page + 1)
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
  }, [hasMore, loading, nextPage])

  const eventSections = useMemo(
    () => getEventSections(events),
    [events],
  )

  const visibleEventSections = selectedView
    ? eventSections.filter(
        (section) =>
          section.title.toLowerCase() === selectedView,
      )
    : eventSections

  const selectedViewLabel = eventViews.find(
    (view) => view.value === selectedView,
  )?.label

  return (
    <div className="my-events-page">
      <header className="my-events-header">
        <div className="my-events-title-row">
          <BackButton fallbackTo="/home" />
          <h1>
            {selectedViewLabel
              ? `${selectedViewLabel} Events`
              : 'My Events'}
          </h1>
        </div>

        <p>
          Keep track of the events you have registered for, from upcoming
          experiences to events you have already attended.
        </p>
      </header>

      <section
        className="my-events-results"
        aria-labelledby="my-events-results-title"
      >
        <div className="my-events-results-heading">
          <div>
            <h2 id="my-events-results-title">Your registrations</h2>

            {!loading && (
              <p className="my-events-count">
                {count} {count === 1 ? 'event' : 'events'} registered
              </p>
            )}
          </div>
        </div>

        <nav className="my-events-tabs" aria-label="My event sections">
          <Link
            to="/my/events"
            className={!selectedView ? 'is-active' : ''}
            aria-current={!selectedView ? 'page' : undefined}
          >
            All
          </Link>

          {eventViews.map((view) => (
            <Link
              key={view.value}
              to={`/my/events?view=${view.value}`}
              className={selectedView === view.value ? 'is-active' : ''}
              aria-current={
                selectedView === view.value ? 'page' : undefined
              }
            >
              {view.label}
            </Link>
          ))}
        </nav>

        <div className="my-events-content">
          {loading ? (
            <div className="my-events-state" role="status">
              <span
                className="my-events-loading-indicator"
                aria-hidden="true"
              />
              <p>Loading your events...</p>
            </div>
          ) : error && events.length === 0 ? (
            <div className="my-events-state my-events-error" role="alert">
              <h3>Your events are temporarily unavailable</h3>
              <p>{error}</p>

              <button
                type="button"
                className="my-events-retry"
                onClick={() => setRetry((previous) => previous + 1)}
              >
                Try again
              </button>
            </div>
          ) : visibleEventSections.length === 0 ? (
            <div className="my-events-state my-events-empty" role="status">
              <div className="my-events-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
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
              </div>

              <h3>
                {selectedViewLabel
                  ? `No ${selectedViewLabel.toLowerCase()} events`
                  : 'You have no registered events yet'}
              </h3>

              <p>
                {selectedViewLabel
                  ? 'Your registered events in this section will appear here.'
                  : 'Explore BYB events and register for experiences you want to be part of.'}
              </p>

              {!selectedView && (
                <Link to="/events" className="my-events-discover">
                  Discover events
                </Link>
              )}
            </div>
          ) : (
            <>
              {visibleEventSections.map((section) => (
                <section
                  className="my-events-section"
                  key={section.title}
                  aria-label={`${section.title} events`}
                >
                  <h3>{section.title}</h3>

                  <div className="my-events-list">
                    {section.events.map((event) => (
                      <EventCard
                        key={event.id}
                        event={event}
                        compact
                      />
                    ))}
                  </div>
                </section>
              ))}

              {error && (
                <p className="my-events-inline-error" role="alert">
                  {error}
                </p>
              )}

              {hasMore && (
                <div className="my-events-load-more">
                  <button
                    type="button"
                    className="my-events-load-more-button"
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
