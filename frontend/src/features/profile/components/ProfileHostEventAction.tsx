import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'

import { hubsApi, type HubListItem } from '../../../services/hubsApi'

export default function ProfileHostEventAction({
  username,
  hasCreatedClubs,
}: {
  username: string
  hasCreatedClubs: boolean
}) {
  const { user } = useAuth()
  const [clubState, setClubState] = useState<{
    username: string
    clubs: HubListItem[]
  }>({ username: '', clubs: [] })
  const [chooserOpen, setChooserOpen] = useState(false)
  const clubs =
    hasCreatedClubs && clubState.username === username ? clubState.clubs : []

  useEffect(() => {
    if (!hasCreatedClubs) return

    let active = true
    const loadCreatedClubs = async () => {
      try {
        const firstPage = await hubsApi.getProfileClubs(username, 'created', 1)
        const results = [...firstPage.results]
        let page = firstPage.next
        while (page !== null) {
          const response = await hubsApi.getProfileClubs(username, 'created', page)
          results.push(...response.results)
          page = response.next
        }
        if (active) setClubState({ username, clubs: results })
      } catch (error) {
        console.error('Unable to load created clubs for event hosting:', error)
        if (active) setClubState({ username, clubs: [] })
      }
    }

    void loadCreatedClubs()
    return () => {
      active = false
    }
  }, [hasCreatedClubs, username])

  return (
    <div className="vibespace-host-event-action">
      {user?.email_verified && (
        <>
          <Link to="/events/create" className="vibespace-action-primary">
            Host an individual event
          </Link>
          <Link to="/events/manage" className="vibespace-action-secondary">
            Manage individual events
          </Link>
        </>
      )}
      {clubs.length === 1 && (
        <Link
          to={`/clubs/${encodeURIComponent(clubs[0].id)}/events/create`}
          className="vibespace-action-secondary"
        >
          Host with {clubs[0].name}
        </Link>
      )}
      {clubs.length > 1 && <>
        <button
          className="vibespace-action-secondary"
          type="button"
          aria-expanded={chooserOpen}
          aria-controls="profile-host-event-club-chooser"
          onClick={() => setChooserOpen((open) => !open)}
        >
          Host with a Club
        </button>
        {chooserOpen && (
        <div
          className="vibespace-host-event-chooser"
          id="profile-host-event-club-chooser"
          role="dialog"
          aria-label="Choose a Club to host the event"
        >
          <strong>Which Club will host this event?</strong>
          {clubs.map((club) => (
            <Link
              key={club.id}
              to={`/clubs/${encodeURIComponent(club.id)}/events/create`}
              onClick={() => setChooserOpen(false)}
            >
              {club.name}
            </Link>
          ))}
        </div>
        )}
      </>}
    </div>
  )
}
