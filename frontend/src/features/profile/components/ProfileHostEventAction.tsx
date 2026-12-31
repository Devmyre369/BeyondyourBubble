
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'

import { hubsApi, type HubListItem } from '../../../services/hubsApi'
import ProfileActionIcon from './ProfileActionIcon'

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

  const canHostIndividually = Boolean(user?.email_verified)

  const clubs =
    hasCreatedClubs && clubState.username === username
      ? clubState.clubs
      : []

  const hasHostOptions = canHostIndividually || clubs.length > 0

  useEffect(() => {
    if (!hasCreatedClubs) return

    let active = true

    const loadCreatedClubs = async () => {
      try {
        const firstPage = await hubsApi.getProfileClubs(
          username,
          'created',
          1,
        )

        const results = [...firstPage.results]
        let page = firstPage.next

        while (page !== null) {
          const response = await hubsApi.getProfileClubs(
            username,
            'created',
            page,
          )

          results.push(...response.results)
          page = response.next
        }

        if (active) {
          setClubState({ username, clubs: results })
        }
      } catch (error) {
        console.error(
          'Unable to load created clubs for event hosting:',
          error,
        )

        if (active) {
          setClubState({ username, clubs: [] })
        }
      }
    }

    void loadCreatedClubs()

    return () => {
      active = false
    }
  }, [hasCreatedClubs, username])

  return (
    <>
      {hasHostOptions && (
        <div className="vibespace-host-event-action">
          <button
            className="vibespace-action-primary vibespace-profile-icon-button"
            type="button"
            aria-label="Host an event"
            title="Host an event"
            aria-expanded={chooserOpen}
            aria-haspopup="dialog"
            aria-controls="profile-host-event-club-chooser"
            onClick={() => setChooserOpen((open) => !open)}
          >
            <ProfileActionIcon name="calendar" />
          </button>

          {chooserOpen && (
            <div
              className="vibespace-host-event-chooser"
              id="profile-host-event-club-chooser"
              role="dialog"
              aria-label="Choose how to host your event"
            >
              <strong>Choose an event organiser</strong>

              {canHostIndividually && (
                <Link
                  className="vibespace-host-event-option"
                  to="/events/create"
                  onClick={() => setChooserOpen(false)}
                >
                  <span>Individual event</span>
                  <small>You host the event yourself</small>
                </Link>
              )}

              {clubs.length > 0 && (
                <>
                  <p className="vibespace-host-event-section-label">
                    Club event
                  </p>

                  {clubs.map((club) => (
                    <Link
                      className="vibespace-host-event-option"
                      key={club.id}
                      to={`/clubs/${encodeURIComponent(club.id)}/events/create`}
                      onClick={() => setChooserOpen(false)}
                    >
                      <span>{club.name}</span>
                      <small>Host on behalf of this Club</small>
                    </Link>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  )
}
