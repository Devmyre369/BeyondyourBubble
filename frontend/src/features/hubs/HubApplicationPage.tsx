import axios from 'axios'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  hubsApi,
  type HubApplication,
  type HubDiscoveryResponse,
  type HubType,
} from '../../services/hubsApi'
import './hub-application.css'

const HUB_TYPE_LABELS: Record<HubType, string> = {
  college: 'College',
  college_club: 'College club',
  college_department: 'College department',
  organisation: 'Organisation',
  company: 'Company',
  community: 'Community',
}

function getErrorText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value.map(getErrorText).filter(Boolean).join(' ')
  }
  return ''
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      const message = Object.values(data).map(getErrorText).find(Boolean)
      if (message) return message
    }
  }
  return 'Your application history could not be loaded. Please try again.'
}

function statusLabel(status: HubApplication['status']) {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

export default function HubApplicationPage() {
  const [applications, setApplications] = useState<HubApplication[]>([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] =
    useState<HubDiscoveryResponse<HubApplication> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    async function loadApplications() {
      try {
        const response = await hubsApi.getMyApplications(page)
        if (!active) return
        setApplications(response.results)
        setPagination(response)
      } catch (requestError) {
        if (active) setError(errorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadApplications()
    return () => {
      active = false
    }
  }, [page, reload])

  return (
    <main className="hub-application-page">
      <header className="hub-application-header">
        <span>APPLICATION HISTORY</span>
        <h1>Historical applications</h1>
        <p>
          View the status and review notes for applications submitted under the
          former Hub application workflow.
        </p>
      </header>

      <div className="hub-application-layout hub-application-history-layout">
        <section
          className="hub-application-status-card"
          aria-labelledby="hub-application-status-title"
          aria-busy={loading}
        >
          <div className="hub-application-section-heading">
            <div>
              <span>PAST REQUESTS</span>
              <h2 id="hub-application-status-title">Application status</h2>
            </div>
            <button
              type="button"
              onClick={() => setReload((current) => current + 1)}
              disabled={loading}
            >
              Refresh
            </button>
          </div>

          {loading && (
            <p className="hub-application-state" role="status">
              Loading your application history…
            </p>
          )}
          {!loading && error && (
            <div>
              <p className="hub-application-error" role="alert">
                {error}
              </p>
              <button
                className="hub-application-retry"
                type="button"
                onClick={() => setReload((current) => current + 1)}
              >
                Try again
              </button>
            </div>
          )}
          {!loading && !error && applications.length === 0 && (
            <p className="hub-application-state">
              You have no historical applications.
            </p>
          )}

          {!loading && !error && (
            <div className="hub-application-list">
              {applications.map((application) => (
                <article className="hub-application-item" key={application.id}>
                  <div className="hub-application-item-heading">
                    <div>
                      <h3>{application.requested_name}</h3>
                      <span>/{application.requested_slug}</span>
                    </div>
                    <strong
                      className={`hub-application-status status-${application.status}`}
                    >
                      {statusLabel(application.status)}
                    </strong>
                  </div>
                  <p>
                    {HUB_TYPE_LABELS[application.hub_type]} · Submitted{' '}
                    {dateLabel(application.created_at)}
                  </p>
                  {application.reviewed_at && (
                    <p>
                      Reviewed {dateLabel(application.reviewed_at)}
                      {application.reviewer_username
                        ? ` by @${application.reviewer_username}`
                        : ''}
                    </p>
                  )}
                  {application.review_notes && (
                    <p className="hub-application-review-notes">
                      {application.review_notes}
                    </p>
                  )}
                  {application.created_hub_id && (
                    <Link to={`/clubs/${application.created_hub_id}`}>
                      Open resulting Club →
                    </Link>
                  )}
                </article>
              ))}
            </div>
          )}

          {!loading &&
            !error &&
            pagination &&
            (pagination.previous !== null || pagination.next !== null) && (
              <nav
                className="hub-application-pagination"
                aria-label="Application pages"
              >
                <button
                  type="button"
                  disabled={!pagination.previous}
                  onClick={() => setPage(pagination.previous || 1)}
                >
                  Previous
                </button>
                <span>Page {page}</span>
                <button
                  type="button"
                  disabled={!pagination.next}
                  onClick={() => setPage(pagination.next || page)}
                >
                  Next
                </button>
              </nav>
            )}
        </section>
      </div>
    </main>
  )
}
