
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { hubsApi, type HubListItem } from '../../services/hubsApi'

export default function RightSidebar() {
  const { user, profile } = useAuth()
  const [clubs, setClubs] = useState<HubListItem[]>([])
  const displayName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim() || profile.username
    : user?.username || 'Your profile'

  useEffect(() => {
    let isCurrent = true
    void hubsApi.getHubs({ hub_type: 'college_club', page: 1 })
      .then((response) => {
        if (isCurrent) setClubs(response.results.slice(0, 4))
      })
      .catch((error) => {
        console.error('Unable to load Clubs in the sidebar:', error)
      })
    return () => { isCurrent = false }
  }, [])

  return (
    <aside className="byb-right-sidebar">
      <section className="byb-context-card byb-intro-card">
        <span className="byb-context-eyebrow">BYB CLUBS</span>
        <h2>Clubs growing on BYB</h2>
        <p>
          Meet people who share your interests and find your community.
        </p>
        {clubs.length > 0 && (
          <ul className="byb-club-list">
            {clubs.map((club) => (
              <li key={club.id}>
                <Link
                  className="byb-club-card"
                  to={`/clubs/${encodeURIComponent(club.id)}`}
                >
                  <span className="byb-club-cover" aria-hidden="true">
                    {club.cover_image && (
                      <img src={club.cover_image} alt="" loading="lazy" />
                    )}
                  </span>
                  <span className="byb-club-initial" aria-hidden="true">
                    {club.logo ? (
                      <img src={club.logo} alt="" loading="lazy" />
                    ) : (
                      club.name.trim().charAt(0).toUpperCase() || 'C'
                    )}
                  </span>
                  <span className="byb-club-name">{club.name}</span>
                  <span className="byb-club-arrow" aria-hidden="true">{'\u2192'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link to="/clubs" className="byb-context-link">
          View all Clubs <span aria-hidden="true">{'\u2192'}</span>
        </Link>
      </section>

      <section className="byb-context-card">
        <span className="byb-context-eyebrow">YOUR BYB SPACE</span>
        <div className="byb-space-identity">
          <Link
            to="/profile"
            className="byb-space-avatar-link"
            aria-label={`Open ${displayName}'s profile`}
          >
            {profile?.profile_picture ? (
              <img src={profile.profile_picture} alt="" loading="lazy" />
            ) : (
              <span aria-hidden="true">{displayName.charAt(0).toUpperCase()}</span>
            )}
          </Link>
          <div className="byb-space-identity-copy">
            <h3>Stay connected</h3>
            {user?.username && <span>@{profile?.username || user.username}</span>}
          </div>
        </div>
        <p>
          Your VibeSpace is where your experiences, thoughts, and event
          moments come together.
        </p>
        <Link to="/profile" className="byb-context-link">
          Visit your profile <span aria-hidden="true">{'\u2192'}</span>
        </Link>
      </section>

      <section className="byb-context-footer">
        <span>BYB. Beyond Your Bubble</span>
        <p>Discover more. Experience more. Connect beyond.</p>
      </section>
    </aside>
  )
}
