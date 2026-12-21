
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'

import { useAuth } from '../../../context/AuthContext'
import {
  profileApi,
  type ProfileStatistics,
} from '../../../services/profileApi'
import VibeSpaceContent from '../components/VibeSpaceContent'
import ProfileConnectionsList from '../components/ProfileConnectionsList'
import ProfileSections from '../components/ProfileSections'
import {
  resolveProfileEventCategory,
  resolveProfileSection,
} from '../components/profileSectionUtils'

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`
    .trim()
    .toUpperCase()
}

function InfoItem({
  label,
  value,
}: {
  label: string
  value: string | number | null | undefined
}) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  return (
    <div className="vibespace-info-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export default function ProfilePage({
  isEventsRoute = false,
}: {
  isEventsRoute?: boolean
}) {
  const { user, profile } = useAuth()
  const { section: sectionParam, category: categoryParam } = useParams()
  const section = isEventsRoute
    ? 'events'
    : resolveProfileSection(sectionParam)
  const eventCategory = resolveProfileEventCategory(categoryParam)

  const [statistics, setStatistics] = useState<ProfileStatistics | null>(null)
  const [statisticsError, setStatisticsError] = useState('')

  useEffect(() => {
    let active = true

    void profileApi.getMyProfileOverview()
      .then((overview) => {
        if (active) {
          setStatistics(overview.statistics)
        }
      })
      .catch((error: unknown) => {
        console.error('Unable to load profile statistics:', error)

        if (active) {
          setStatisticsError('Unable to load profile statistics.')
        }
      })

    return () => {
      active = false
    }
  }, [])

  if (!profile) {
    return null
  }

  if (section === 'events' && categoryParam !== eventCategory) {
    return (
      <Navigate
        to={`/profile/events/${eventCategory}`}
        replace
      />
    )
  }

  const fullName = `${profile.first_name} ${profile.last_name}`.trim()
  const displayName =
    fullName || profile.username || user?.username || 'BYB Member'

  const profileInitial = displayName.charAt(0).toUpperCase()
  const isStudent = profile.profile_type === 'student'

  const hasBackgroundInfo = isStudent
    ? Boolean(
        profile.institution ||
        profile.course ||
        profile.field_of_study ||
        profile.academic_year ||
        profile.graduation_year !== null,
      )
    : Boolean(
        profile.current_organization ||
        profile.job_title ||
        profile.industry ||
        profile.experience_years !== null,
      )

  const hasSkills = Boolean(profile.skills?.length)
  const hasInterests = Boolean(profile.interests?.length)

  const hasOnlinePresence = Boolean(
    profile.linkedin_url ||
    profile.github_url ||
    profile.website_url,
  )

  const hasAboutInfo =
    hasBackgroundInfo ||
    hasSkills ||
    hasInterests ||
    hasOnlinePresence

  return (
    <main className="vibespace-page">
      <div className="vibespace-container">
        <section className="vibespace-profile-card" aria-label="Your profile">
          <div className="vibespace-cover">
            {profile.cover_image && (
              <img
                src={profile.cover_image}
                alt=""
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden'
                }}
              />
            )}
            <div className="vibespace-cover-shade" />
          </div>

          <div className="vibespace-hero">
            <div className="vibespace-identity">
              <div className="vibespace-avatar">
                {profile.profile_picture ? (
                  <img
                    src={profile.profile_picture}
                    alt={`${displayName}'s profile`}
                  />
                ) : (
                  <span>
                    {initials(profile.first_name, profile.last_name) ||
                      profileInitial}
                  </span>
                )}
              </div>

              <div className="vibespace-identity-details">
                <span className="vibespace-profile-type">
                  {isStudent ? 'STUDENT' : 'PROFESSIONAL'}
                </span>

                <h2>{displayName}</h2>

                <p className="vibespace-username">
                  @{profile.username || user?.username}
                </p>

                {profile.byb_signature && (
                  <p className="vibespace-signature">
                    {profile.byb_signature}
                  </p>
                )}
              </div>

              <Link
                to="/edit-profile"
                className="vibespace-edit-button"
              >
                Edit Profile
              </Link>
            </div>

            {profile.bio && (
              <p className="vibespace-bio">{profile.bio}</p>
            )}

            {profile.city && (
              <p className="vibespace-location">
                <span aria-hidden="true">⌖</span>
                {profile.city}
              </p>
            )}
          </div>
        </section>

        {statisticsError && (
          <p className="profile-list-error" role="alert">
            {statisticsError}
          </p>
        )}

        {statistics && (
          <ProfileSections
            basePath="/profile"
            statistics={statistics}
            activeSection={section}
          />
        )}

        {!statistics && !statisticsError && (
          <div className="vibespace-statistics-loading" role="status">
            Loading profile statistics...
          </div>
        )}

        {section === 'posts' && hasAboutInfo && (
          <section className="vibespace-about" aria-label="About you">
            <div className="vibespace-details-heading">
              <div>
                <span className="vibespace-section-label">ABOUT</span>
                <h2>About you</h2>
              </div>
            </div>

            <div className="vibespace-cards">
              {hasBackgroundInfo && (
                <article className="vibespace-card">
                  <div className="vibespace-card-head">
                    <h2>{isStudent ? 'Education' : 'Professional'}</h2>
                  </div>

                  <div className="vibespace-info-grid">
                    {isStudent ? (
                      <>
                        <InfoItem
                          label="Institution"
                          value={profile.institution}
                        />
                        <InfoItem label="Course" value={profile.course} />
                        <InfoItem
                          label="Field of study"
                          value={profile.field_of_study}
                        />
                        <InfoItem
                          label="Academic year"
                          value={profile.academic_year}
                        />
                        <InfoItem
                          label="Graduation year"
                          value={profile.graduation_year}
                        />
                      </>
                    ) : (
                      <>
                        <InfoItem
                          label="Organisation"
                          value={profile.current_organization}
                        />
                        <InfoItem label="Job title" value={profile.job_title} />
                        <InfoItem label="Industry" value={profile.industry} />
                        <InfoItem
                          label="Experience"
                          value={
                            profile.experience_years !== null
                              ? `${profile.experience_years} years`
                              : null
                          }
                        />
                      </>
                    )}
                  </div>
                </article>
              )}

              {hasSkills && (
                <article className="vibespace-card">
                  <div className="vibespace-card-head">
                    <h2>Skills</h2>
                  </div>

                  <div className="vibespace-tags">
                    {profile.skills!.map((item) => (
                      <span className="vibespace-tag" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                </article>
              )}

              {hasInterests && (
                <article className="vibespace-card">
                  <div className="vibespace-card-head">
                    <h2>Interests</h2>
                  </div>

                  <div className="vibespace-tags">
                    {profile.interests!.map((item) => (
                      <span className="vibespace-tag" key={item}>
                        {item}
                      </span>
                    ))}
                  </div>
                </article>
              )}

              {hasOnlinePresence && (
                <article className="vibespace-card">
                  <div className="vibespace-card-head">
                    <h2>Links</h2>
                  </div>

                  <div className="vibespace-links">
                    {profile.linkedin_url && (
                      <a
                        href={profile.linkedin_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        LinkedIn ↗
                      </a>
                    )}

                    {profile.github_url && (
                      <a
                        href={profile.github_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        GitHub ↗
                      </a>
                    )}

                    {profile.website_url && (
                      <a
                        href={profile.website_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Website ↗
                      </a>
                    )}
                  </div>
                </article>
              )}
            </div>
          </section>
        )}

        <div className="vibespace-content-body">
          {section !== 'followers' &&
            section !== 'following' &&
            section !== 'events' && (
              <VibeSpaceContent
                key={user?.username || 'anonymous'}
                username={profile.username || user?.username || ''}
                section={section}
              />
            )}

          {(section === 'followers' || section === 'following') && (
            <ProfileConnectionsList
              key={`${profile.username}:${section}`}
              username={profile.username || user?.username || ''}
              relationship={section}
            />
          )}
        </div>
      </div>
    </main>
  )
}
