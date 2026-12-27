import { useEffect, useRef, useState } from 'react'

import {
  vibespaceApi,
  type ProfileEvent,
} from '../../../services/vibespaceApi'
import type { ProfileEventCategory } from './profileSectionUtils'

interface EventsState {
  identity: string
  events: ProfileEvent[]
  nextPage: number | null
  initialLoading: boolean
  initialError: boolean
  loadingMore: boolean
  loadMoreError: boolean
}

function formatLabel(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function formatEventDateTime(startsAt: string | null, endsAt: string | null) {
  const dateFormatter = new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const timeFormatter = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })
  const start = startsAt ? new Date(startsAt) : null
  const end = endsAt ? new Date(endsAt) : null
  const validStart = start && !Number.isNaN(start.getTime()) ? start : null
  const validEnd = end && !Number.isNaN(end.getTime()) ? end : null

  if (validStart) {
    const formattedStart = `${dateFormatter.format(validStart)} · ${timeFormatter.format(validStart)}`
    return validEnd
      ? `${formattedStart} – ${timeFormatter.format(validEnd)}`
      : formattedStart
  }

  return validEnd
    ? `Ends ${dateFormatter.format(validEnd)} · ${timeFormatter.format(validEnd)}`
    : null
}

function mergeUniqueEvents(
  current: ProfileEvent[],
  incoming: ProfileEvent[],
) {
  const knownIds = new Set(current.map((event) => event.id))
  return [
    ...current,
    ...incoming.filter((event) => {
      if (knownIds.has(event.id)) return false
      knownIds.add(event.id)
      return true
    }),
  ]
}

export default function ProfileEventsContent({
  username,
  category,
}: {
  username: string
  category: ProfileEventCategory
}) {
  const identity = `${username}\u0000${category}`
  const [retryCount, setRetryCount] = useState(0)
  const requestIdentity = `${identity}\u0000${retryCount}`
  const generationRef = useRef(0)
  const loadMoreRequestRef = useRef<object | null>(null)
  const [state, setState] = useState<EventsState>({
    identity: requestIdentity,
    events: [],
    nextPage: null,
    initialLoading: true,
    initialError: false,
    loadingMore: false,
    loadMoreError: false,
  })
  const currentState: EventsState =
    state.identity === requestIdentity
      ? state
      : {
          identity: requestIdentity,
          events: [],
          nextPage: null,
          initialLoading: true,
          initialError: false,
          loadingMore: false,
          loadMoreError: false,
        }

  useEffect(() => {
    const generation = ++generationRef.current
    let active = true
    loadMoreRequestRef.current = null

    void vibespaceApi
      .getProfileEvents(username, category, 1)
      .then((response) => {
        if (!active || generationRef.current !== generation) return

        setState({
          identity: requestIdentity,
          events: mergeUniqueEvents([], response.results),
          nextPage: response.next,
          initialLoading: false,
          initialError: false,
          loadingMore: false,
          loadMoreError: false,
        })
      })
      .catch((error: unknown) => {
        console.error('Unable to load profile events:', error)
        if (!active || generationRef.current !== generation) return

        setState({
          identity: requestIdentity,
          events: [],
          nextPage: null,
          initialLoading: false,
          initialError: true,
          loadingMore: false,
          loadMoreError: false,
        })
      })

    return () => {
      active = false
    }
  }, [category, requestIdentity, username])

  const loadMore = () => {
    const page = currentState.nextPage
    if (
      page === null ||
      currentState.loadingMore ||
      currentState.initialLoading ||
      loadMoreRequestRef.current
    ) {
      return
    }

    const generation = generationRef.current
    const request = {}
    loadMoreRequestRef.current = request
    setState((previous) =>
      previous.identity === requestIdentity
        ? { ...previous, loadingMore: true, loadMoreError: false }
        : previous,
    )

    void vibespaceApi
      .getProfileEvents(username, category, page)
      .then((response) => {
        if (
          generationRef.current !== generation ||
          loadMoreRequestRef.current !== request
        ) {
          return
        }

        setState((previous) =>
          previous.identity === requestIdentity
            ? {
                ...previous,
                events: mergeUniqueEvents(previous.events, response.results),
                nextPage: response.next,
                loadingMore: false,
                loadMoreError: false,
              }
            : previous,
        )
      })
      .catch((error: unknown) => {
        console.error('Unable to load more profile events:', error)
        if (
          generationRef.current !== generation ||
          loadMoreRequestRef.current !== request
        ) {
          return
        }

        setState((previous) =>
          previous.identity === requestIdentity
            ? { ...previous, loadingMore: false, loadMoreError: true }
            : previous,
        )
      })
      .finally(() => {
        if (loadMoreRequestRef.current === request) {
          loadMoreRequestRef.current = null
        }
      })
  }

  return (
    <section className="profile-events-content" aria-label="Profile events">
      {currentState.initialLoading && (
        <div className="profile-list-state" role="status">
          Loading events...
        </div>
      )}

      {!currentState.initialLoading && currentState.initialError && (
        <div className="profile-list-state profile-list-error" role="alert">
          <h3>Events couldn't be loaded</h3>
          <p>Please try again.</p>
          <button
            className="profile-load-more"
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {!currentState.initialLoading &&
        !currentState.initialError &&
        currentState.events.length === 0 &&
        currentState.nextPage === null && (
          <div className="profile-list-state">
            <h3>No events to show</h3>
            <p>Events in this category will appear here.</p>
          </div>
        )}

      {!currentState.initialLoading &&
        !currentState.initialError &&
        currentState.events.length > 0 && (
          <div className="profile-events-list">
            {currentState.events.map((event) => {
              const dateTime = formatEventDateTime(
                event.starts_at,
                event.ends_at,
              )
              const location = [event.venue_name.trim(), event.city.trim()]
                .filter(Boolean)
                .join(', ')

              return (
                <article className="profile-event-card" key={event.id}>
                  <div className="profile-event-card-heading">
                    <h2>{event.title}</h2>
                    <span
                      className="profile-event-status"
                      data-status={event.status}
                    >
                      {formatLabel(event.status)}
                    </span>
                  </div>
                  <div className="profile-event-tags">
                    <span>{formatLabel(event.category)}</span>
                    <span>{formatLabel(event.format)}</span>
                  </div>
                  {(dateTime || location) && (
                    <p className="profile-event-details">
                      {dateTime && <span>{dateTime}</span>}
                      {location && <span>{location}</span>}
                    </p>
                  )}
                  <p className="profile-event-organizer">
                    Organized by {event.organising_hub?.name ||
                      (event.organising_user_username
                        ? `@${event.organising_user_username}`
                        : 'a BYB member')}
                  </p>
                </article>
              )
            })}
          </div>
        )}

      {!currentState.initialLoading &&
        !currentState.initialError &&
        currentState.nextPage !== null && (
          <>
            {currentState.loadMoreError && (
              <p className="profile-list-state profile-list-error" role="alert">
                More events couldn't be loaded. Your current events are still
                available.
              </p>
            )}
            <button
              className="profile-load-more"
              type="button"
              disabled={currentState.loadingMore}
              onClick={loadMore}
            >
              {currentState.loadingMore
                ? 'Loading events...'
                : currentState.loadMoreError
                  ? 'Retry loading events'
                  : 'Load more events'}
            </button>
          </>
        )}
    </section>
  )
}
