import axios from 'axios'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { useFollowState } from '../../context/useFollowState'
import {
  profileApi,
  type ProfileOverview,
} from '../../services/profileApi'
import FollowButton from '../profile/components/FollowButton'
import ShareProfileButton from '../profile/components/ShareProfileButton'
import VibeSpaceProfile from '../profile/components/VibeSpaceProfile'
import HandshakeButton from '../handshakes/HandshakeButton'
import BackButton from '../../components/navigation/BackButton'
import {
  resolveProfileClubCategory,
  resolveProfileEventCategory,
  resolveProfileSection,
} from '../profile/components/profileSectionUtils'
import './search-page.css'

type ProfileLoadState =
  | { username: string; status: 'loaded'; overview: ProfileOverview }
  | { username: string; status: 'not-found' | 'private' | 'error' }

export default function PublicUserProfilePage({
  isEventsRoute = false,
  isClubsRoute = false,
}: {
  isEventsRoute?: boolean
  isClubsRoute?: boolean
}) {
  const {
    username = '',
    section: sectionParam,
    category: categoryParam,
  } = useParams()
  const { user, isAuthenticated } = useAuth()
  const section = isEventsRoute
    ? 'events'
    : isClubsRoute
      ? 'clubs'
      : resolveProfileSection(sectionParam)
  const eventCategory = resolveProfileEventCategory(categoryParam)
  const clubCategory = resolveProfileClubCategory(categoryParam)
  const [state, setState] = useState<ProfileLoadState | null>(null)

  useEffect(() => {
    let active = true

    void profileApi
      .getPublicProfileOverview(username)
      .then((overview) => {
        if (active) setState({ username, status: 'loaded', overview })
      })
      .catch((error: unknown) => {
        if (!active) return

        const status = axios.isAxiosError(error)
          ? error.response?.status
          : undefined

        if (status !== 403 && status !== 404) {
          console.error('Unable to load public profile:', error)
        }

        setState({
          username,
          status:
            status === 404
              ? 'not-found'
              : status === 403
                ? 'private'
                : 'error',
        })
      })

    return () => {
      active = false
    }
  }, [username])

  const currentState = state?.username === username ? state : null
  const loadedOverview =
    currentState?.status === 'loaded' ? currentState.overview : null
  const { state: followState } = useFollowState(
    loadedOverview?.profile.username || username,
    loadedOverview?.is_following ?? false,
    loadedOverview?.statistics.followers_count,
  )

  if (!currentState) {
    return (
      <main className="public-profile-page">
        <div className="search-page-state" role="status">
          Loading profile...
        </div>
      </main>
    )
  }

  if (currentState.status !== 'loaded') {
    const message =
      currentState.status === 'not-found'
        ? 'This profile could not be found.'
        : currentState.status === 'private'
          ? 'This profile is private.'
          : 'We could not load this profile. Please try again later.'

    return (
      <main className="public-profile-page">
        <div
          className={`search-page-state${currentState.status === 'error' ? ' search-page-error' : ''}`}
          role={currentState.status === 'error' ? 'alert' : 'status'}
        >
          {message}
        </div>
      </main>
    )
  }

  const { profile, statistics } = currentState.overview
  const isOwnProfile = user?.username === profile.username

  if (profile.visibility === 'private' && !isOwnProfile) {
    return (
      <main className="public-profile-page">
        <div className="search-page-state" role="status">
          This profile is private.
        </div>
      </main>
    )
  }

  if (isEventsRoute && categoryParam !== eventCategory) {
    return (
      <Navigate
        to={`/users/${encodeURIComponent(profile.username)}/events/${eventCategory}`}
        replace
      />
    )
  }

  if (isClubsRoute && categoryParam !== clubCategory) {
    return (
      <Navigate
        to={`/users/${encodeURIComponent(profile.username)}/clubs/${clubCategory}`}
        replace
      />
    )
  }

  if (
    !isEventsRoute &&
    !isClubsRoute &&
    (!sectionParam || sectionParam !== section)
  ) {
    return (
      <Navigate
        to={`/users/${encodeURIComponent(profile.username)}/${section}`}
        replace
      />
    )
  }

  const followersCount =
    followState?.followersCount ?? statistics.followers_count

  return (
    <main className="vibespace-profile-page">
      {isAuthenticated && !isOwnProfile && (
        <div className="vibespace-profile-back">
          <BackButton fallbackTo="/home" />
        </div>
      )}
      <VibeSpaceProfile
        key={profile.username}
        profile={profile}
        statistics={{ ...statistics, followers_count: followersCount }}
        basePath={`/users/${encodeURIComponent(profile.username)}`}
        section={section}
        eventCategory={eventCategory}
        clubCategory={clubCategory}
        isOwner={isOwnProfile}
        showAbout={isOwnProfile || profile.visibility === 'public'}
        actions={
          isOwnProfile ? (
            <div className="vibespace-profile-actions">
              <Link to="/edit-profile" className="vibespace-action-primary">
                Edit Profile
              </Link>
              <ShareProfileButton
                username={profile.username}
                displayName={
                  `${profile.first_name} ${profile.last_name}`.trim() ||
                  profile.username
                }
              />
              <Link to="/settings" className="vibespace-action-secondary">
                Settings
              </Link>
            </div>
          ) : (
            <div className="vibespace-profile-actions vibespace-public-profile-actions">
              <FollowButton
                username={profile.username}
                initialFollowing={currentState.overview.is_following}
                className="vibespace-public-follow"
              />
              <HandshakeButton username={profile.username} />
            </div>
          )
        }
      />
    </main>
  )
}
