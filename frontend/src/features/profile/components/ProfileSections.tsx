
import { Link } from 'react-router-dom'

import type { ProfileStatistics } from '../../../services/profileApi'
import type { ProfileSection } from './profileSectionUtils'

const contentSections: {
  key: ProfileSection
  label: string
}[] = [
  { key: 'posts', label: 'All' },
  { key: 'vibes', label: 'Vibes' },
  { key: 'moments', label: 'Moments' },
]

export default function ProfileSections({
  basePath,
  statistics,
  activeSection,
}: {
  basePath: string
  statistics: ProfileStatistics
  activeSection: ProfileSection
}) {
  return (
    <div className="profile-navigation">
      <nav className="profile-section-tabs" aria-label="Profile content">
        {contentSections.map(({ key, label }) => {
          const count =
            key === 'posts'
              ? statistics.posts_count
              : key === 'vibes'
                ? statistics.vibes_count
                : statistics.moments_count

          return (
            <Link
              key={key}
              to={`${basePath}/${key}`}
              className={activeSection === key ? 'active' : ''}
              aria-current={activeSection === key ? 'page' : undefined}
            >
              {label}
              <span>{count}</span>
            </Link>
          )
        })}
      </nav>

      <nav
        className="profile-section-connections"
        aria-label="Profile connections"
      >
        <Link
          to={`${basePath}/followers`}
          className={activeSection === 'followers' ? 'active' : ''}
          aria-current={activeSection === 'followers' ? 'page' : undefined}
        >
          <strong>{statistics.followers_count}</strong>
          <span>Followers</span>
        </Link>

        <Link
          to={`${basePath}/following`}
          className={activeSection === 'following' ? 'active' : ''}
          aria-current={activeSection === 'following' ? 'page' : undefined}
        >
          <strong>{statistics.following_count}</strong>
          <span>Following</span>
        </Link>
      </nav>
    </div>
  )
}
