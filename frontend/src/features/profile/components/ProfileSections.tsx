
import { Link } from 'react-router-dom'

import type { ProfileStatistics } from '../../../services/profileApi'
import type { ProfileSection } from './profileSectionUtils'

const contentSections: {
  key: ProfileSection
  label: string
}[] = [
  { key: 'moments', label: 'Moments' },
  { key: 'events', label: 'Events' },
  { key: 'clubs', label: 'Clubs' },
  { key: 'followers', label: 'Followers' },
  { key: 'following', label: 'Following' },
]

export default function ProfileSections({
  basePath,
  statistics,
  activeSection,
}: {
  basePath: string
  statistics: ProfileStatistics | null
  activeSection: ProfileSection
}) {
  const normalizedSection =
    activeSection === 'posts' || activeSection === 'vibes'
      ? 'moments'
      : activeSection

  return (
    <div className="profile-navigation">
      <nav className="profile-section-tabs" aria-label="Profile content">
        {contentSections.map(({ key, label }) => {
          const count =
            key === 'events'
              ? statistics?.events_registered ?? null
              : null

          const destination =
            key === 'events'
              ? `${basePath}/events/registered`
              : key === 'clubs'
                ? `${basePath}/clubs/joined`
                : `${basePath}/${key}`

          const isActive = normalizedSection === key

          return (
            <Link
              key={key}
              to={destination}
              className={isActive ? 'active' : ''}
              aria-current={isActive ? 'page' : undefined}
            >
              {label}
              {count !== null && <span>{count}</span>}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
