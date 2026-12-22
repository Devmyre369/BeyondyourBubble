import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  hubsApi,
  type HubListItem,
} from '../../../services/hubsApi'
import type { ProfileClubCategory } from './profileSectionUtils'

interface ClubsState {
  identity: string
  clubs: HubListItem[]
  nextPage: number | null
  initialLoading: boolean
  initialError: boolean
  loadingMore: boolean
  loadMoreError: boolean
}

function mergeUniqueClubs(current: HubListItem[], incoming: HubListItem[]) {
  const ids = new Set(current.map((club) => club.id))
  return [
    ...current,
    ...incoming.filter((club) => {
      if (ids.has(club.id)) return false
      ids.add(club.id)
      return true
    }),
  ]
}

export default function ProfileClubsContent({
  username,
  category,
}: {
  username: string
  category: ProfileClubCategory
}) {
  const identity = `${username}\u0000${category}`
  const [retryCount, setRetryCount] = useState(0)
  const requestIdentity = `${identity}\u0000${retryCount}`
  const generationRef = useRef(0)
  const loadMoreRequestRef = useRef<object | null>(null)
  const [state, setState] = useState<ClubsState>({
    identity: requestIdentity,
    clubs: [],
    nextPage: null,
    initialLoading: true,
    initialError: false,
    loadingMore: false,
    loadMoreError: false,
  })
  const currentState =
    state.identity === requestIdentity
      ? state
      : {
          identity: requestIdentity,
          clubs: [],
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

    void hubsApi
      .getProfileClubs(username, category, 1)
      .then((response) => {
        if (!active || generationRef.current !== generation) return
        setState({
          identity: requestIdentity,
          clubs: mergeUniqueClubs([], response.results),
          nextPage: response.next,
          initialLoading: false,
          initialError: false,
          loadingMore: false,
          loadMoreError: false,
        })
      })
      .catch((error: unknown) => {
        console.error('Unable to load profile clubs:', error)
        if (!active || generationRef.current !== generation) return
        setState({
          identity: requestIdentity,
          clubs: [],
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

    void hubsApi
      .getProfileClubs(username, category, page)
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
                clubs: mergeUniqueClubs(previous.clubs, response.results),
                nextPage: response.next,
                loadingMore: false,
                loadMoreError: false,
              }
            : previous,
        )
      })
      .catch((error: unknown) => {
        console.error('Unable to load more profile clubs:', error)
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
    <section className="profile-clubs-content" aria-label="Profile clubs">
      {currentState.initialLoading && (
        <div className="profile-list-state" role="status">
          Loading clubs...
        </div>
      )}

      {!currentState.initialLoading && currentState.initialError && (
        <div className="profile-list-state profile-list-error" role="alert">
          <h3>Clubs couldn't be loaded</h3>
          <p>The profile Clubs list is unavailable. Please try again.</p>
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
        currentState.clubs.length === 0 && (
          <div className="profile-list-state">
            <h3>No {category === 'joined' ? 'joined' : 'created'} Clubs yet</h3>
            <p>
              {category === 'joined'
                ? 'Approved Club memberships will appear here.'
                : 'Public Clubs created by this profile will appear here.'}
            </p>
          </div>
        )}

      {!currentState.initialLoading &&
        !currentState.initialError &&
        currentState.clubs.length > 0 && (
          <div className="profile-club-list">
            {currentState.clubs.map((club) => (
              <article className="profile-club-card" key={club.id}>
                <Link
                  className="profile-club-identity"
                  to={`/clubs/${encodeURIComponent(club.id)}`}
                >
                  {club.logo ? (
                    <img src={club.logo} alt="" loading="lazy" />
                  ) : (
                    <span aria-hidden="true">
                      {club.name.trim().charAt(0).toUpperCase() || 'C'}
                    </span>
                  )}
                  <span className="profile-club-copy">
                    <strong>{club.name}</strong>
                    <small>
                      {club.hub_type.replace(/_/g, ' ')}
                      {club.city.trim() ? ` · ${club.city}` : ''}
                    </small>
                    {club.short_description.trim() && (
                      <small>{club.short_description}</small>
                    )}
                  </span>
                </Link>
                {club.is_verified && (
                  <span className="profile-club-verified">Verified</span>
                )}
              </article>
            ))}
          </div>
        )}

      {!currentState.initialLoading &&
        !currentState.initialError &&
        currentState.clubs.length > 0 &&
        currentState.nextPage !== null && (
          <>
            {currentState.loadMoreError && (
              <p className="profile-list-state profile-list-error" role="alert">
                More Clubs couldn't be loaded. Your current Clubs are still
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
                ? 'Loading Clubs...'
                : currentState.loadMoreError
                  ? 'Retry loading Clubs'
                  : 'Load more Clubs'}
            </button>
          </>
        )}
    </section>
  )
}
