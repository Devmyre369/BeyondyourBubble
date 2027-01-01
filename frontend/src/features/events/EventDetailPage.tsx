import axios from 'axios'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

import { eventsApi, type Event, type EventReportCategory } from '../../services/eventsApi'
import { getEventMapUrl } from './eventsListingState'
import {
  getVenueDirectionsUrl,
  parseVenueCoordinates,
} from './components/venueCoordinates'
import './event-detail.css'

function formatDateTime(value: string | null, options: Intl.DateTimeFormatOptions) {
  if (!value) return 'To be announced'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'To be announced'
    : new Intl.DateTimeFormat(undefined, options).format(date)
}

function label(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
}

export default function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>()
  const { isAuthenticated } = useAuth()
  const [event, setEvent] = useState<Event | null>(null)
  const [loadedEventId, setLoadedEventId] = useState('')
  const [state, setState] = useState<'ready' | 'not-found' | 'error'>('ready')
  const [registrationBusy, setRegistrationBusy] = useState(false)
  const [registrationError, setRegistrationError] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportCategory, setReportCategory] = useState<EventReportCategory>('other')
  const [reportExplanation, setReportExplanation] = useState('')
  const [reportBusy, setReportBusy] = useState(false)
  const [reportMessage, setReportMessage] = useState('')
  const [reportError, setReportError] = useState('')

  useEffect(() => {
    let active = true
    if (!eventId) return
    void eventsApi.getEvent(eventId).then((result) => {
      if (!active) return
      setEvent(result)
      setLoadedEventId(eventId)
      setState('ready')
    }).catch((error: unknown) => {
      if (!active) return
      setLoadedEventId(eventId)
      setState(axios.isAxiosError(error) && error.response?.status === 404 ? 'not-found' : 'error')
    })
    return () => { active = false }
  }, [eventId])

  const isLoading = loadedEventId !== eventId
  if (isLoading || state !== 'ready' || !event) {
    return (
      <section className="event-detail-page" aria-busy={isLoading}>
        <div className="event-detail-state" role={state === 'error' ? 'alert' : 'status'}>
          {isLoading ? 'Loading event…' : state === 'not-found' ? 'This event is unavailable or has not been approved for public viewing.' : 'We could not load this event. Please try again.'}
        </div>
      </section>
    )
  }

  const dateOptions: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
  const timeOptions: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
  const venueCoordinates = event.format === 'online'
    ? null
    : parseVenueCoordinates(event.venue_latitude, event.venue_longitude)
  const venueMapUrl = venueCoordinates
    ? `https://www.openstreetmap.org/?mlat=${venueCoordinates.latitude}&mlon=${venueCoordinates.longitude}#map=17/${venueCoordinates.latitude}/${venueCoordinates.longitude}`
    : ''
  const bybMapUrl = venueCoordinates
    ? getEventMapUrl(event.id, {}, venueCoordinates)
    : ''
  const venueDirectionsUrl = venueCoordinates
    ? getVenueDirectionsUrl(venueCoordinates)
    : ''

  async function toggleRegistration() {
    if (!event || registrationBusy) return
    setRegistrationBusy(true)
    setRegistrationError('')
    try {
      const result = event.is_registered
        ? await eventsApi.cancelRegistration(event.id)
        : await eventsApi.registerForEvent(event.id)
      setEvent((previous) => previous ? { ...previous, is_registered: result.is_registered } : previous)
    } catch (error) {
      setRegistrationError(axios.isAxiosError(error) && error.response?.status === 401
        ? 'Please sign in again to manage your registration.'
        : 'Your registration could not be updated. Please try again.')
    } finally {
      setRegistrationBusy(false)
    }
  }

  async function submitReport() {
    if (!event || reportBusy) return
    setReportBusy(true)
    setReportError('')
    try {
      await eventsApi.reportEvent(event.id, {
        category: reportCategory,
        explanation: reportExplanation.trim(),
      })
      setReportMessage('Your report was submitted to BYB for review.')
      setReportOpen(false)
      setReportExplanation('')
    } catch (error) {
      setReportError(axios.isAxiosError(error) && error.response?.status === 409
        ? 'You already have an active report for this event.'
        : 'Your report could not be submitted. Please try again.')
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <main className="event-detail-page">
      <article className="event-detail-card">
        <div className="event-detail-cover">
          {event.cover_image_url && <img src={event.cover_image_url} alt={`${event.title} cover`} />}
          <span className="event-detail-cover-mark">BYB EVENTS</span>
        </div>
        <div className="event-detail-body">
          <div className="event-detail-meta">
            <span>{label(event.category)}</span><span>{label(event.format)}</span><span>{label(event.status)}</span>
          </div>
          <h1>{event.title}</h1>
          <p className="event-detail-organiser">
            {event.organiser_kind === 'external'
              ? <>Organised by {event.external_organiser_url
                  ? <a href={event.external_organiser_url} target="_blank" rel="noopener noreferrer">{event.external_organiser_name}</a>
                  : event.external_organiser_name}</>
              : <>Organised by {event.organiser_type === 'club'
              ? (event.organising_hub
                  ? <Link to={`/clubs/${encodeURIComponent(event.organising_hub)}`}>{event.organising_hub_name || 'Club'}</Link>
                  : event.organising_hub_name || 'Club')
              : (event.organising_user_username
                  ? <Link to={`/users/${encodeURIComponent(event.organising_user_username)}`}>@{event.organising_user_username}</Link>
                  : 'a BYB member')}</>}
            {event.share_submitter_attribution && event.submitted_by_username && <> · Shared by <Link to={`/users/${encodeURIComponent(event.submitted_by_username)}`}>@{event.submitted_by_username}</Link></>}
          </p>
          <section className="event-detail-report" aria-label="Report this event">
            {isAuthenticated ? (
              <>
                {!reportOpen && !reportMessage && (
                  <button type="button" onClick={() => setReportOpen(true)}>Report this event</button>
                )}
                {reportMessage && <p role="status">{reportMessage}</p>}
                {reportOpen && (
                  <form onSubmit={(submitEvent) => { submitEvent.preventDefault(); void submitReport() }}>
                    <label htmlFor="event-report-category">Reason</label>
                    <select id="event-report-category" value={reportCategory} onChange={(changeEvent) => setReportCategory(changeEvent.currentTarget.value as EventReportCategory)}>
                      <option value="safety">Safety concern</option>
                      <option value="fraud">Fraud or scam</option>
                      <option value="misleading">Misleading information</option>
                      <option value="impersonation">Impersonation</option>
                      <option value="spam">Spam</option>
                      <option value="harmful">Harmful content</option>
                      <option value="other">Other</option>
                    </select>
                    <label htmlFor="event-report-explanation">Details (optional)</label>
                    <textarea id="event-report-explanation" value={reportExplanation} maxLength={5000} onChange={(changeEvent) => setReportExplanation(changeEvent.currentTarget.value)} />
                    {reportError && <p role="alert">{reportError}</p>}
                    <button type="submit" disabled={reportBusy}>{reportBusy ? 'Submitting...' : 'Submit report'}</button>
                    <button type="button" onClick={() => setReportOpen(false)} disabled={reportBusy}>Cancel</button>
                  </form>
                )}
              </>
            ) : <Link to="/login">Sign in to report this event</Link>}
          </section>
          {event.registration_mode === 'external' && event.external_registration_url && (
            <div className="event-detail-registration"><a href={event.external_registration_url} target="_blank" rel="noopener noreferrer">Register with organiser</a></div>
          )}
          {event.registration_mode === 'internal' && event.status === 'published' && event.starts_at && new Date(event.starts_at) > new Date() && (
            <div className="event-detail-registration">
              {isAuthenticated ? (
                <button type="button" onClick={() => void toggleRegistration()} disabled={registrationBusy}>
                  {registrationBusy ? 'Updating…' : event.is_registered ? 'Cancel registration' : 'Join event'}
                </button>
              ) : <Link to="/login">Sign in to join this event</Link>}
              {registrationError && <p role="alert">{registrationError}</p>}
            </div>
          )}
          {event.registration_mode === 'none' && <p className="event-detail-registration">No registration is required for this Event.</p>}
          <dl className="event-detail-facts">
            <div><dt>Starts</dt><dd>{formatDateTime(event.starts_at, dateOptions)}{event.starts_at && ` · ${formatDateTime(event.starts_at, timeOptions)}`}</dd></div>
            <div><dt>Ends</dt><dd>{formatDateTime(event.ends_at, dateOptions)}{event.ends_at && ` · ${formatDateTime(event.ends_at, timeOptions)}`}</dd></div>
            <div><dt>Location</dt><dd>{event.format === 'online' ? 'Online' : [event.venue_name, event.city].filter(Boolean).join(', ') || 'To be announced'}</dd></div>
            {event.venue_address && <div><dt>Address</dt><dd>{event.venue_address}</dd></div>}
            {venueCoordinates && (
              <div>
                <dt>Map location</dt>
                <dd>
                  {venueCoordinates.latitude.toFixed(6)}, {venueCoordinates.longitude.toFixed(6)}
                  <div className="event-detail-map-actions">
                    <Link to={bybMapUrl}>View on BYB Map</Link>
                    <a href={venueMapUrl} target="_blank" rel="noopener noreferrer">
                      View on OpenStreetMap
                    </a>
                    <a href={venueDirectionsUrl} target="_blank" rel="noopener noreferrer">
                      Get directions
                    </a>
                  </div>
                </dd>
              </div>
            )}
            {event.official_source_url && (
              <div>
                <dt>Official source</dt>
                <dd><a href={event.official_source_url} target="_blank" rel="noopener noreferrer">{event.official_source_url}</a></dd>
              </div>
            )}
          </dl>
          <section className="event-detail-description">
            <h2>About this event</h2>
            <p>{event.description || 'The organiser has not added a description yet.'}</p>
          </section>
          {(event.online_join_url || event.online_access_instructions) && (
            <section className="event-detail-online">
              <h2>Joining information</h2>
              {event.online_access_instructions && <p>{event.online_access_instructions}</p>}
              {event.online_join_url && <a href={event.online_join_url} target="_blank" rel="noopener noreferrer">Open event link</a>}
            </section>
          )}
        </div>
      </article>
    </main>
  )
}
