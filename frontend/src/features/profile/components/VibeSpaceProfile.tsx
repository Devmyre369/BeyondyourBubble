import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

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
        profile.graduation_year !== null,
      )
    : Boolean(
        profile.current_organization ||
        profile.job_title ||
        profile.industry ||
        profile.experience_years !== null,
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
        <span>
          <span className="vibespace-eyebrow">ABOUT</span>
          <strong>Background, skills and interests</strong>
        </span>
        <span className="vibespace-about-toggle-icon" aria-hidden="true">
          {expanded ? '−' : '+'}
        </span>
      </button>

      <div
        className="vibespace-about-details"
        id="vibespace-about-details"
        hidden={!expanded}
      >
          {hasBackground && (
            <section className="vibespace-about-group">
              <h2>{isStudent ? 'Education' : 'Professional background'}</h2>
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
}: {
  basePath: string
  statistics: ProfileStatisticsData | null
  error: string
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

  const groups: { label: string; items: StatisticLink[] }[] = [
    {
      label: 'Content',
      items: [
        { label: 'Vibes', value: statistics.vibes_count, path: `${basePath}/vibes` },
        { label: 'Moments', value: statistics.moments_count, path: `${basePath}/moments` },
        { label: 'Followers', value: statistics.followers_count, path: `${basePath}/followers` },
        { label: 'Following', value: statistics.following_count, path: `${basePath}/following` },
      ],
    },
    {
      label: 'Events',
      items: [
        { label: 'Registered', value: statistics.events_registered, path: `${basePath}/events/registered` },
        { label: 'Attended', value: statistics.events_attended, path: `${basePath}/events/attended` },
        { label: 'Organized', value: statistics.events_organized, path: `${basePath}/events/organized` },
      ],
    },
    {
      label: 'Clubs',
      items: [
        { label: 'Joined', value: statistics.clubs_joined, path: `${basePath}/clubs/joined` },
        { label: 'Created', value: statistics.clubs_created, path: `${basePath}/clubs/created` },
      ],
    },
  ]

  return (
    <section className="vibespace-statistics" aria-label="Profile statistics">
      {groups.map((group) => (
        <div className="vibespace-statistics-group" key={group.label}>
          <h2>{group.label}</h2>
          <div className="vibespace-statistics-items">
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
        </div>
      ))}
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
  const [failedAvatarUrl, setFailedAvatarUrl] = useState('')
  const [profileContentExpanded, setProfileContentExpanded] = useState(false)
  const displayName =
    `${profile.first_name} ${profile.last_name}`.trim() || profile.username
  const avatarFailed = failedAvatarUrl === profile.profile_picture
  const contentGroup =
    section === 'events'
      ? 'Events'
      : section === 'clubs'
        ? 'Clubs'
        : 'Content'
  const contentDetailsId = `vibespace-profile-${profile.username}-content-details`

  return (
    <div className="vibespace-profile">
      <header className="vibespace-profile-header">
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
          <span className="vibespace-profile-type">
            {profile.profile_type === 'student' ? 'STUDENT' : 'PROFESSIONAL'}
          </span>
          <h1>{displayName}</h1>
          <p className="vibespace-profile-username">@{profile.username}</p>
          {profile.byb_signature && (
            <p className="vibespace-profile-signature">{profile.byb_signature}</p>
          )}
        </div>

        {actions}

        {(profile.bio || profile.city) && (
          <div className="vibespace-profile-summary">
            {profile.bio && <p className="vibespace-profile-bio">{profile.bio}</p>}
            {profile.city && (
              <p className="vibespace-profile-location">
                <span aria-hidden="true">⌖</span>
                {profile.city}
              </p>
            )}
          </div>
        )}
      </header>

      {showAbout && <ProfileAbout profile={profile} />}

      <ProfileStatistics
        basePath={basePath}
        statistics={statistics}
        error={statisticsError}
      />

      <section
        className="vibespace-about vibespace-profile-content-panel"
        aria-label={`${contentGroup} profile section`}
      >
        <button
          className="vibespace-about-toggle"
          type="button"
          aria-expanded={profileContentExpanded}
          aria-controls={contentDetailsId}
          onClick={() => setProfileContentExpanded((previous) => !previous)}
        >
          <span>
            <span className="vibespace-eyebrow">PROFILE</span>
            <strong>{contentGroup}</strong>
          </span>
          <span className="vibespace-about-toggle-icon" aria-hidden="true">
            {profileContentExpanded ? '−' : '+'}
          </span>
        </button>

        <div
          className="vibespace-profile-content-details"
          id={contentDetailsId}
          hidden={!profileContentExpanded}
        >
          <ProfileSections
            basePath={basePath}
            statistics={statistics}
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
            {section === 'followers' || section === 'following' ? (
              <ProfileConnectionsList
                key={`${profile.username}:${section}`}
                username={profile.username}
                relationship={section}
              />
            ) : null}
            {section === 'posts' ||
            section === 'vibes' ||
            section === 'moments' ? (
              <VibeSpaceContent
                key={`${profile.username}:${section}`}
                username={profile.username}
                section={section}
                isOwner={isOwner}
              />
            ) : null}
          </div>
        </div>
      </section>
    </div>
  )
}
