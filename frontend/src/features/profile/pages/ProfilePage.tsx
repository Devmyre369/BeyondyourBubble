
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'

import { useAuth } from '../../../context/AuthContext'
import BackButton from '../../../components/navigation/BackButton'
import { getRouteBackFallback } from '../../../components/navigation/routeBackFallback'
import {
  profileApi,
  type ProfileStatistics,
} from '../../../services/profileApi'
import ShareProfileButton from '../components/ShareProfileButton'
import ProfileHostEventAction from '../components/ProfileHostEventAction'
import ProfileActionIcon from '../components/ProfileActionIcon'
import VibeSpaceProfile from '../components/VibeSpaceProfile'
import {
  resolveProfileClubCategory,
  resolveProfileEventCategory,
  resolveProfileSection,
} from '../components/profileSectionUtils'

export default function ProfilePage({
  isEventsRoute = false,
  isClubsRoute = false,
}: {
  isEventsRoute?: boolean
  isClubsRoute?: boolean
}) {
  const { profile } = useAuth()
  const location = useLocation()
  const { section: sectionParam, category: categoryParam } = useParams()
  const section = isEventsRoute
    ? 'events'
    : isClubsRoute
      ? 'clubs'
      : resolveProfileSection(sectionParam)
  const eventCategory = resolveProfileEventCategory(categoryParam)
  const clubCategory = resolveProfileClubCategory(categoryParam)
  const [statistics, setStatistics] = useState<ProfileStatistics | null>(null)
  const [statisticsError, setStatisticsError] = useState('')

  useEffect(() => {
    let active = true

    void profileApi.getMyProfileOverview()
      .then((overview) => {
        if (active) setStatistics(overview.statistics)
      })
      .catch((error: unknown) => {
        console.error('Unable to load profile statistics:', error)
        if (active) setStatisticsError('Unable to load profile statistics.')
      })

    return () => {
      active = false
    }
  }, [])

  if (!profile) return null

  if (isEventsRoute && categoryParam !== eventCategory) {
    return <Navigate to={`/profile/events/${eventCategory}`} replace />
  }

  if (isClubsRoute && categoryParam !== clubCategory) {
    return <Navigate to={`/profile/clubs/${clubCategory}`} replace />
  }

  if (
    !isEventsRoute &&
    !isClubsRoute &&
    (!sectionParam || sectionParam !== section)
  ) {
    return <Navigate to={`/profile/${section}`} replace />
  }

  return (
    <main className="vibespace-profile-page">
      <div className="vibespace-profile-back">
        <BackButton
          fallbackTo={getRouteBackFallback(
            location.pathname,
            location.state,
            true,
          )}
        />
      </div>

      <VibeSpaceProfile
        profile={profile}
        statistics={statistics}
        statisticsError={statisticsError}
        basePath="/profile"
        section={section}
        eventCategory={eventCategory}
        clubCategory={clubCategory}
        isOwner
        showAbout
        actions={
          <div className="vibespace-profile-actions">
            <Link
              to="/edit-profile"
              className="vibespace-action-primary vibespace-profile-icon-button"
              aria-label="Edit profile"
              title="Edit profile"
            >
              <ProfileActionIcon name="edit" />
            </Link>

            <ShareProfileButton
              username={profile.username}
              displayName={
                `${profile.first_name} ${profile.last_name}`.trim() ||
                profile.username
              }
            />

            <ProfileHostEventAction
              username={profile.username}
              hasCreatedClubs={(statistics?.clubs_created ?? 0) > 0}
            />

            <Link
              to="/settings"
              className="vibespace-action-secondary vibespace-profile-icon-button"
              aria-label="Settings"
              title="Settings"
            >
              <ProfileActionIcon name="settings" />
            </Link>
          </div>
        }
      />
    </main>
  )
}
