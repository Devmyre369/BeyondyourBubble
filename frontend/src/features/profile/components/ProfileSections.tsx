
import { Link } from 'react-router-dom'

import type { ProfileStatistics } from '../../../services/profileApi'
import type { ProfileSection } from './profileSectionUtils'

const contentSections: {
  key: ProfileSection
  label: string
}[] = [
  { key: 'posts', label: 'Posts' },
  { key: 'vibes', label: 'Vibes' },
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
  return (
    <div className="profile-navigation">
      <nav className="profile-section-tabs" aria-label="Profile content">
        {contentSections.map(({ key, label }) => {
          const count =
            key === 'events' ? statistics?.events_registered ?? null : null

          return (
            <Link
              key={key}
              to={
                key === 'events'
                  ? `${basePath}/events/registered`
                  : key === 'clubs'
                    ? `${basePath}/clubs/joined`
                    : `${basePath}/${key}`
              }
              className={activeSection === key ? 'active' : ''}
              aria-current={activeSection === key ? 'page' : undefined}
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
