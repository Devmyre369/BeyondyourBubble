import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { hubsApi, type HubListItem } from '../../services/hubsApi'

export default function FeedClubsSection() {
  const [clubs, setClubs] = useState<HubListItem[]>([])

  useEffect(() => {
    let isCurrent = true
    void hubsApi.getHubs({ hub_type: 'college_club', page: 1 })
      .then((response) => {
        if (isCurrent) setClubs(response.results.slice(0, 6))
      })
      .catch((error) => {
        console.error('Unable to load Clubs in the feed:', error)
      })
    return () => { isCurrent = false }
  }, [])

  return (
    <section className="feed-clubs" aria-labelledby="feed-clubs-title">
      <div className="feed-clubs-heading">
        <div>
          <span className="feed-clubs-eyebrow">BYB CLUBS</span>
          <h2 id="feed-clubs-title">Clubs growing on BYB</h2>
        </div>
        <Link to="/clubs">View all <span aria-hidden="true">{'\u2192'}</span></Link>
      </div>
      {clubs.length > 0 ? (
        <div className="feed-clubs-list">
          {clubs.map((club) => (
            <Link
              className="feed-club-card"
              key={club.id}
              to={`/clubs/${encodeURIComponent(club.id)}`}
            >
              <span className="feed-club-cover" aria-hidden="true">
                {club.cover_image && <img src={club.cover_image} alt="" loading="lazy" />}
              </span>
              <span className="feed-club-logo" aria-hidden="true">
                {club.logo ? (
                  <img src={club.logo} alt="" loading="lazy" />
                ) : (
                  club.name.trim().charAt(0).toUpperCase() || 'C'
                )}
              </span>
              <span className="feed-club-name">{club.name}</span>
              <span className="feed-club-arrow" aria-hidden="true">{'\u2192'}</span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="feed-clubs-empty">Explore all Clubs and find your community.</p>
      )}
    </section>
  )
}
