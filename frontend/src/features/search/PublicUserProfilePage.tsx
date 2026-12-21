
import axios from 'axios'
import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import { useFollowState } from '../../context/useFollowState'
import {
  profileApi,
  type ProfileOverview,
} from '../../services/profileApi'
import VibeSpaceContent from '../profile/components/VibeSpaceContent'
import FollowButton from '../profile/components/FollowButton'
import HandshakeButton from '../handshakes/HandshakeButton'
import ProfileConnectionsList from '../profile/components/ProfileConnectionsList'
import ProfileSections from '../profile/components/ProfileSections'
import {
  resolveProfileEventCategory,
  resolveProfileSection,
} from '../profile/components/profileSectionUtils'
import '../profile/pages/vibespace.css'
import './search-page.css'

type ProfileLoadState =
  | { username: string; status: 'loaded'; overview: ProfileOverview }
  | { username: string; status: 'not-found' | 'private' | 'error' }

export default function PublicUserProfilePage({
  isEventsRoute = false,
}: {
  isEventsRoute?: boolean
}) {
  const {
    username = '',
    section: sectionParam,
    category: categoryParam,
  } = useParams()
  const { user } = useAuth()
  const section = isEventsRoute
    ? 'events'
    : resolveProfileSection(sectionParam)
  const eventCategory = resolveProfileEventCategory(categoryParam)
  const [state, setState] = useState<ProfileLoadState | null>(null)

  useEffect(() => {
    let active = true

    void profileApi
      .getPublicProfileOverview(username)
      .then((overview) => {
        if (active) {
          setState({ username, status: 'loaded', overview })
        }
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

  const currentState =
    state?.username === username ? state : null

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

  if (section === 'events' && categoryParam !== eventCategory) {
    return (
      <Navigate
        to={`/users/${encodeURIComponent(profile.username)}/events/${eventCategory}`}
        replace
      />
    )
  }

  const fullName = `${profile.first_name} ${profile.last_name}`.trim()
  const displayName = fullName || profile.username

  const initials = `${profile.first_name.charAt(0)}${profile.last_name.charAt(0)}`
    .trim()
    .toUpperCase()

  const followersCount =
    followState?.followersCount ?? statistics.followers_count

  return (
    <main className="public-profile-page">
      <article className="public-profile-card">
        <div className="public-profile-cover">
          {profile.cover_image && (
            <img
              src={profile.cover_image}
              alt=""
              onError={(event) => {
                event.currentTarget.style.visibility = 'hidden'
              }}
            />
          )}
          <div aria-hidden="true" />
        </div>

        <div className="public-profile-identity">
          {profile.profile_picture ? (
            <img
              className="public-profile-avatar"
              src={profile.profile_picture}
              alt={`${displayName}'s profile`}
            />
          ) : (
            <span
              className="public-profile-avatar-placeholder"
              aria-hidden="true"
            >
              {initials || profile.username.charAt(0).toUpperCase()}
            </span>
          )}

          <div className="public-profile-identity-copy">
            <h1>{displayName}</h1>
            <p>
              @{profile.username}
              {profile.profile_type && ` · ${profile.profile_type}`}
            </p>
          </div>

          {!isOwnProfile && (
            <div className="public-profile-actions">
              <FollowButton
                username={profile.username}
                initialFollowing={currentState.overview.is_following}
                initialFollowersCount={statistics.followers_count}
                className="public-profile-follow"
              />
              <HandshakeButton username={profile.username} />
            </div>
          )}
        </div>

        <div className="public-profile-body">
          {profile.byb_signature && (
            <p className="public-profile-city">
              {profile.byb_signature}
            </p>
          )}

          {profile.bio && (
            <p className="public-profile-bio">{profile.bio}</p>
          )}

          {profile.city && (
            <p className="public-profile-city">
              <span aria-hidden="true">⌖</span> {profile.city}
            </p>
          )}
        </div>
      </article>

      <ProfileSections
        basePath={`/users/${encodeURIComponent(profile.username)}`}
        statistics={{
          ...statistics,
          followers_count: followersCount,
        }}
        activeSection={section}
      />

      {section === 'followers' || section === 'following' ? (
        <ProfileConnectionsList
          key={`${profile.username}:${section}`}
          username={profile.username}
          relationship={section}
        />
      ) : section === 'events' ? null : (
        <div className="public-profile-content">
          <VibeSpaceContent
            key={`${profile.username}:${section}`}
            username={profile.username}
            section={section}
          />
        </div>
      )}
    </main>
  )
}
