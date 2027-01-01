
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { useAuth } from '../../../context/AuthContext'
import BackButton from '../../../components/navigation/BackButton'
import { getRouteBackFallback } from '../../../components/navigation/routeBackFallback'
import type {
  ProfileStatistics as ProfileStatisticsData,
  UserProfile,
} from '../../../services/profileApi'
import ProfileConnectionsList from './ProfileConnectionsList'
import ProfileEventsContent from './ProfileEventsContent'
import ProfileSections from './ProfileSections'
import ProfileClubsContent from './ProfileClubsContent'
import VibeSpaceContent from './VibeSpaceContent'
import type {
  ProfileClubCategory,
  ProfileEventCategory,
  ProfileSection,
} from './profileSectionUtils'
import './profile-display.css'
import '../pages/vibespace.css'

interface VibeSpaceProfileProps {
  profile: UserProfile
  statistics: ProfileStatisticsData | null
  statisticsError?: string
  basePath: string
  section: ProfileSection
  eventCategory: ProfileEventCategory
  clubCategory: ProfileClubCategory
  isOwner: boolean
  showAbout: boolean
  actions: ReactNode
}

interface StatisticLink {
  label: string
  value: number
  path: string
}

function initials(profile: UserProfile, displayName: string) {
  const nameInitials = `${profile.first_name.charAt(0)}${profile.last_name.charAt(0)}`
    .trim()
    .toUpperCase()

  return nameInitials || displayName.charAt(0).toUpperCase()
}

function hasValue(value: string | number | null | undefined) {
  return value !== null && value !== undefined && value !== ''
}

function InfoItem({
  label,
  value,
}: {
  label: string
  value: string | number | null | undefined
}) {
  if (!hasValue(value)) return null

  return (
    <div className="vibespace-about-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function ProfileAbout({ profile }: { profile: UserProfile }) {
  const [expanded, setExpanded] = useState(false)

  const isStudent = profile.profile_type === 'student'

  const hasBackground = isStudent
    ? Boolean(
        profile.institution ||
        profile.course ||
        profile.field_of_study ||
        profile.academic_year ||
        hasValue(profile.graduation_year),
      )
    : Boolean(
        profile.current_organization ||
        profile.job_title ||
        profile.industry ||
        hasValue(profile.experience_years),
      )

  const hasSkills = profile.skills.length > 0
  const hasInterests = profile.interests.length > 0

  const links = [
    { label: 'LinkedIn', url: profile.linkedin_url },
    { label: 'GitHub', url: profile.github_url },
    { label: 'Website', url: profile.website_url },
  ].filter((link) => Boolean(link.url))

  const hasAbout =
    hasBackground || hasSkills || hasInterests || links.length > 0

  if (!hasAbout) return null

  return (
    <section className="vibespace-about" aria-label="About">
      <button
        className="vibespace-about-toggle"
        type="button"
        aria-expanded={expanded}
        aria-controls="vibespace-about-details"
        onClick={() => setExpanded((previous) => !previous)}
      >
        <span className="vibespace-about-heading">
          <span className="vibespace-about-heading-icon" aria-hidden="true">
            ◈
          </span>

          <span className="vibespace-about-heading-copy">
            <strong>About</strong>
            <small>Background, skills and interests</small>
          </span>
        </span>

        <span className="vibespace-about-toggle-icon" aria-hidden="true">
          {expanded ? '−' : '⌄'}
        </span>
      </button>

      <div
        className="vibespace-about-details"
        id="vibespace-about-details"
        hidden={!expanded}
      >
        {hasBackground && (
          <section className="vibespace-about-group">
            <h2>
              {isStudent ? 'Education' : 'Professional background'}
            </h2>

            <div className="vibespace-about-grid">
              {isStudent ? (
                <>
                  <InfoItem label="Institution" value={profile.institution} />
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
                    label="Organization"
                    value={profile.current_organization}
                  />
                  <InfoItem label="Job title" value={profile.job_title} />
                  <InfoItem label="Industry" value={profile.industry} />
                  <InfoItem
                    label="Experience"
                    value={
                      profile.experience_years === null
                        ? null
                        : `${profile.experience_years} years`
                    }
                  />
                </>
              )}
            </div>
          </section>
        )}

        {hasSkills && (
          <section className="vibespace-about-group">
            <h2>Skills</h2>

            <div className="vibespace-tags">
              {profile.skills.map((skill) => (
                <span className="vibespace-tag" key={skill}>
                  {skill}
                </span>
              ))}
            </div>
          </section>
        )}

        {hasInterests && (
          <section className="vibespace-about-group">
            <h2>Interests</h2>

            <div className="vibespace-tags">
              {profile.interests.map((interest) => (
                <span className="vibespace-tag" key={interest}>
                  {interest}
                </span>
              ))}
            </div>
          </section>
        )}

        {links.length > 0 && (
          <section className="vibespace-about-group">
            <h2>Links</h2>

            <div className="vibespace-about-links">
              {links.map(({ label, url }) => (
                <a
                  href={url}
                  key={label}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {label}
                  <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  )
}

function ProfileStatistics({
  basePath,
  statistics,
  error,
  isOwner,
}: {
  basePath: string
  statistics: ProfileStatisticsData | null
  error: string
  isOwner: boolean
}) {
  if (!statistics) {
    return error ? (
      <p className="profile-list-state profile-list-error" role="alert">
        {error}
      </p>
    ) : (
      <div className="vibespace-statistics-loading" role="status">
        Loading profile statistics...
      </div>
    )
  }

  const momentsItems: StatisticLink[] = [
    {
      label: 'Moments',
      value: statistics.vibes_count + statistics.moments_count,
      path: `${basePath}/moments`,
    },
    {
      label: 'Followers',
      value: statistics.followers_count,
      path: `${basePath}/followers`,
    },
    {
      label: 'Following',
      value: statistics.following_count,
      path: `${basePath}/following`,
    },
  ]

  const clubItems: StatisticLink[] = [
    {
      label: 'Joined',
      value: statistics.clubs_joined,
      path: `${basePath}/clubs/joined`,
    },
    {
      label: 'Created',
      value: statistics.clubs_created,
      path: `${basePath}/clubs/created`,
    },
  ]

  const groups = [
    {
      key: 'moments',
      title: 'Moments',
      items: momentsItems,
    },
    {
      key: 'clubs',
      title: isOwner ? 'Your Clubs' : 'Clubs',
      items: clubItems,
    },
  ]

  return (
    <section className="vibespace-statistics" aria-label="Profile activity">
      <h2 className="vibespace-statistics-heading">
        <span aria-hidden="true">⌁</span>
        {isOwner ? 'Your Activity' : 'Activity'}
      </h2>

      <div className="vibespace-statistics-groups">
        {groups.map((group) => (
          <section
            className={`vibespace-statistics-group vibespace-statistics-group-${group.key}`}
            key={group.key}
            aria-label={group.title}
          >
            <h3>{group.title}</h3>

            <div className="vibespace-statistics-group-items">
              {group.items.map((item) => (
                <Link
                  className="vibespace-statistic"
                  key={item.label}
                  to={item.path}
                >
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </section>
  )
}

function ProfileSubNavigation({
  basePath,
  section,
  eventCategory,
  clubCategory,
}: Pick<
  VibeSpaceProfileProps,
  'basePath' | 'section' | 'eventCategory' | 'clubCategory'
>) {
  const categories =
    section === 'events'
      ? [
          { key: 'registered', label: 'Registered' },
          { key: 'attended', label: 'Attended' },
          { key: 'organized', label: 'Organized' },
        ]
      : section === 'clubs'
        ? [
            { key: 'joined', label: 'Joined' },
            { key: 'created', label: 'Created' },
          ]
        : []

  if (categories.length === 0) return null

  const activeCategory = section === 'events' ? eventCategory : clubCategory

  return (
    <nav
      className="profile-sub-navigation"
      aria-label={`${section === 'events' ? 'Event' : 'Club'} categories`}
    >
      {categories.map(({ key, label }) => (
        <Link
          key={key}
          to={`${basePath}/${section}/${key}`}
          className={activeCategory === key ? 'active' : ''}
          aria-current={activeCategory === key ? 'page' : undefined}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}

export default function VibeSpaceProfile({
  profile,
  statistics,
  statisticsError = '',
  basePath,
  section,
  eventCategory,
  clubCategory,
  isOwner,
  showAbout,
  actions,
}: VibeSpaceProfileProps) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  const [failedAvatarUrl, setFailedAvatarUrl] = useState('')

  const displayName =
    `${profile.first_name} ${profile.last_name}`.trim() || profile.username

  const avatarFailed = failedAvatarUrl === profile.profile_picture

  const isMomentsSection =
    section === 'posts' || section === 'vibes' || section === 'moments'

  return (
    <div className="vibespace-profile">
      <header className="vibespace-profile-header">
        {isAuthenticated && (
          <div className="vibespace-profile-header-back">
            <BackButton
              fallbackTo={getRouteBackFallback(
                location.pathname,
                location.state,
                isAuthenticated,
              )}
            />
          </div>
        )}
        <div className="vibespace-profile-identity-group">
          <div className="vibespace-profile-avatar">
            {profile.profile_picture && !avatarFailed ? (
              <img
                src={profile.profile_picture}
                alt={`${displayName}'s profile`}
                onError={() => setFailedAvatarUrl(profile.profile_picture)}
              />
            ) : (
              <span aria-hidden="true">{initials(profile, displayName)}</span>
            )}
          </div>

          <div className="vibespace-profile-identity">
            <div className="vibespace-profile-identity-top">
              <div className="vibespace-profile-name-group">
                <span className="vibespace-profile-type">
                  {profile.profile_type === 'student'
                    ? 'STUDENT'
                    : 'PROFESSIONAL'}
                </span>

                <h1>{displayName}</h1>

                <p className="vibespace-profile-username">
                  @{profile.username}
                </p>
              </div>

              {actions && (
                <div className="vibespace-profile-actions-wrapper">
                  {actions}
                </div>
              )}
            </div>

            {profile.byb_signature && (
              <p className="vibespace-profile-signature">
                {profile.byb_signature}
              </p>
            )}

            {profile.bio && (
              <p className="vibespace-profile-bio">{profile.bio}</p>
            )}

            {profile.city && (
              <p className="vibespace-profile-location">
                <span aria-hidden="true">⌖</span>
                {profile.city}
              </p>
            )}
          </div>
        </div>
      </header>

      <ProfileStatistics
        basePath={basePath}
        statistics={statistics}
        error={statisticsError}
        isOwner={isOwner}
      />

      {showAbout && <ProfileAbout profile={profile} />}

      <section
        className="vibespace-profile-content-panel"
        aria-label="Profile content"
      >
        <ProfileSections
          basePath={basePath}
          activeSection={section}
        />

        <ProfileSubNavigation
          basePath={basePath}
          section={section}
          eventCategory={eventCategory}
          clubCategory={clubCategory}
        />

        <div className="vibespace-profile-content">
          {section === 'events' && (
            <ProfileEventsContent
              key={`${profile.username}:${eventCategory}`}
              username={profile.username}
              category={eventCategory}
            />
          )}

          {section === 'clubs' && (
            <ProfileClubsContent
              key={`${profile.username}:${clubCategory}`}
              username={profile.username}
              category={clubCategory}
            />
          )}

          {(section === 'followers' || section === 'following') && (
            <ProfileConnectionsList
              key={`${profile.username}:${section}`}
              username={profile.username}
              relationship={section}
            />
          )}

          {isMomentsSection && (
            <VibeSpaceContent
              key={`${profile.username}:${section}`}
              username={profile.username}
              section={
                section === 'vibes' || section === 'moments'
                  ? section
                  : 'posts'
              }
              isOwner={isOwner}
            />
          )}
        </div>
      </section>
    </div>
  )
}
