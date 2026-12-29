
import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import BackButton from '../../components/navigation/BackButton'
import { getRouteBackFallback } from '../../components/navigation/routeBackFallback'
import {
  hubsApi,
  type HubDetail,
} from '../../services/hubsApi'

import HubEditModal from './HubEditModal'
import HubMembershipPanel from './HubMembershipPanel'
import HubVerificationPanel from './HubVerificationPanel'
import './hub-settings.css'

type SettingsSection = 'general' | 'members' | 'verification'

type PageState =
  | 'loading'
  | 'error'
  | 'notFound'
  | 'unauthorized'
  | 'success'

const SETTINGS_SECTIONS: {
  id: SettingsSection
  label: string
  description: string
}[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Club identity and public information',
  },
  {
    id: 'members',
    label: 'Members',
    description: 'Membership and team management',
  },
  {
    id: 'verification',
    label: 'Verification',
    description: 'BYB identity verification',
  },
]

export default function HubSettingsPage() {
  const { clubId } = useParams<{ clubId: string }>()
  const location = useLocation()

  const backFallback = getRouteBackFallback(
    location.pathname,
    location.state,
    true,
  )

  const [hub, setHub] = useState<HubDetail | null>(null)
  const [pageState, setPageState] = useState<PageState>('loading')
  const [activeSection, setActiveSection] =
    useState<SettingsSection>('general')
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  const loadHub = useCallback(async () => {
    if (!clubId) {
      setHub(null)
      setPageState('notFound')
      return
    }

    setPageState('loading')

    try {
      const result = await hubsApi.getHub(clubId)
      setHub(result)
      setPageState(result.can_edit ? 'success' : 'unauthorized')
    } catch (error) {
      setHub(null)

      if (
        axios.isAxiosError(error) &&
        error.response?.status === 404
      ) {
        setPageState('notFound')
      } else {
        console.error('Club settings loading failed:', error)
        setPageState('error')
      }
    }
  }, [clubId])

  useEffect(() => {
    void loadHub()
  }, [loadHub, retryCount])

  const handleHubUpdated = (updatedHub: HubDetail) => {
    setHub(updatedHub)
    setIsEditOpen(false)
    setPageState(updatedHub.can_edit ? 'success' : 'unauthorized')
  }

  const handlePermissionError = () => {
    setIsEditOpen(false)
    void loadHub()
  }

  return (
    <section className="hub-settings-page">
      <header className="hub-settings-header">
        <BackButton
          fallbackTo={backFallback}
          className="hub-settings-back-button"
        />

        <div className="hub-settings-heading">
          <span className="hub-settings-eyebrow">CLUB MANAGEMENT</span>
          <h1>Club Settings</h1>
          {hub && (
            <p>
              Manage <strong>{hub.name}</strong> and its members.
            </p>
          )}
        </div>
      </header>

      {pageState === 'loading' && (
        <div className="hub-settings-state" role="status">
          <span className="hub-settings-loader" aria-hidden="true" />
          <h2>Loading settings</h2>
          <p>Retrieving Club information...</p>
        </div>
      )}

      {pageState === 'error' && (
        <div className="hub-settings-state" role="alert">
          <h2>Settings unavailable</h2>
          <p>
            We couldn't load these Club settings. Check your connection
            and try again.
          </p>
          <button
            type="button"
            onClick={() => setRetryCount((previous) => previous + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {pageState === 'notFound' && (
        <div className="hub-settings-state">
          <h2>Club not found</h2>
          <p>This Club may no longer be available.</p>
          <Link to="/clubs">Explore Clubs</Link>
        </div>
      )}

      {pageState === 'unauthorized' && (
        <div className="hub-settings-state">
          <h2>Access restricted</h2>
          <p>
            Only the Club Owner and approved Admins can access Club
            settings.
          </p>
          <Link to={clubId ? `/clubs/${clubId}` : '/clubs'}>
            Return to Club
          </Link>
        </div>
      )}

      {pageState === 'success' && hub && (
        <div className="hub-settings-layout">
          <nav
            className="hub-settings-navigation"
            aria-label="Club settings sections"
          >
            {SETTINGS_SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                className={
                  activeSection === section.id
                    ? 'hub-settings-nav-item active'
                    : 'hub-settings-nav-item'
                }
                aria-current={
                  activeSection === section.id ? 'page' : undefined
                }
                onClick={() => setActiveSection(section.id)}
              >
                <span>{section.label}</span>
                <small>{section.description}</small>
              </button>
            ))}
          </nav>

          <main className="hub-settings-content">
            {activeSection === 'general' && (
              <section
                className="hub-settings-section"
                aria-labelledby="hub-settings-general-title"
              >
                <div className="hub-settings-section-heading">
                  <div>
                    <span className="hub-settings-eyebrow">
                      CLUB PROFILE
                    </span>
                    <h2 id="hub-settings-general-title">
                      General information
                    </h2>
                    <p>
                      Manage how your Club appears to people across BYB.
                    </p>
                  </div>

                  <button
                    className="hub-settings-primary-button"
                    type="button"
                    onClick={() => setIsEditOpen(true)}
                  >
                    Edit Club
                  </button>
                </div>

                <div className="hub-settings-general-card">
                  <div className="hub-settings-club-identity">
                    <div className="hub-settings-logo">
                      {hub.logo ? (
                        <img src={hub.logo} alt="" />
                      ) : (
                        <span>
                          {hub.name.trim().charAt(0).toUpperCase() || 'C'}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3>{hub.name}</h3>
                      <span className="hub-settings-club-type">
                        College Club
                      </span>
                    </div>
                  </div>

                  <div className="hub-settings-detail-list">
                    <div>
                      <span>Short description</span>
                      <p>
                        {hub.short_description.trim() ||
                          'No short description added.'}
                      </p>
                    </div>

                    <div>
                      <span>City</span>
                      <p>{hub.city.trim() || 'Not specified'}</p>
                    </div>

                    <div>
                      <span>College / parent organisation</span>
                      <p>
                        {hub.college_or_parent_organisation.trim() ||
                          'Not specified'}
                      </p>
                    </div>

                    <div>
                      <span>Website</span>
                      <p>
                        {hub.website.trim() ? (
                          <a
                            href={hub.website}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {hub.website}
                          </a>
                        ) : (
                          'Not added'
                        )}
                      </p>
                    </div>

                    <div>
                      <span>Membership policy</span>
                      <p>Open membership</p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {activeSection === 'members' && (
              <section
                className="hub-settings-section"
                aria-labelledby="hub-settings-members-title"
              >
                <div className="hub-settings-section-heading">
                  <div>
                    <span className="hub-settings-eyebrow">
                      TEAM MANAGEMENT
                    </span>
                    <h2 id="hub-settings-members-title">
                      Members and roles
                    </h2>
                    <p>
                      Invite people, manage member roles, and maintain
                      your Club team.
                    </p>
                  </div>
                </div>

                <HubMembershipPanel
                  key={`settings-members-${hub.id}`}
                  hubId={hub.id}
                  mode="settings"
                />
              </section>
            )}

            {activeSection === 'verification' && (
              <section
                className="hub-settings-section"
                aria-labelledby="hub-settings-verification-title"
              >
                <div className="hub-settings-section-heading">
                  <div>
                    <span className="hub-settings-eyebrow">
                      BYB IDENTITY REVIEW
                    </span>
                    <h2 id="hub-settings-verification-title">
                      Club verification
                    </h2>
                    <p>
                      Request official verification and track the
                      review status of your Club.
                    </p>
                  </div>
                </div>

                <HubVerificationPanel
                  key={`settings-verification-${hub.id}`}
                  hub={hub}
                />
              </section>
            )}
          </main>
        </div>
      )}

      {pageState === 'success' && hub && isEditOpen && (
        <HubEditModal
          hub={hub}
          canEdit={hub.can_edit}
          onClose={() => setIsEditOpen(false)}
          onUpdated={handleHubUpdated}
          onPermissionError={handlePermissionError}
        />
      )}
    </section>
  )
}
