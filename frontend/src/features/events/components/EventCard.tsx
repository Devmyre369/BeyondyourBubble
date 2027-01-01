
import { useState } from 'react'
import type { Event } from '../../../services/eventsApi'
import { Link } from 'react-router-dom'
import './event-card.css'

export interface EventCardProps {
  event: Event
  onSelect?: (event: Event) => void
  showRegistration?: boolean
  isAuthenticated?: boolean
  registrationLoading?: boolean
  onToggleRegistration?: (event: Event) => void
  compact?: boolean
  mapHref?: string
}

function getEventDateTime(startsAt: string | null, endsAt: string | null) {
  if (!startsAt) {
    return { date: 'Date to be announced', time: '' }
  }

  const date = new Date(startsAt)

  if (Number.isNaN(date.getTime())) {
    return { date: 'Date to be announced', time: '' }
  }

  const timeFormat = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  })

  const startTime = timeFormat.format(date)
  const endDate = endsAt ? new Date(endsAt) : null

  const time = endDate && !Number.isNaN(endDate.getTime())
    ? `${startTime} – ${timeFormat.format(endDate)}`
    : startTime

  return {
    date: new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(date),
    time,
  }
}

function formatLabel(value: string) {
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function OrganiserIdentity({ event }: { event: Event }) {
  const imageUrl = event.organiser_type === 'club'
    ? event.organising_hub_logo
    : event.organiser_type === 'individual'
      ? event.organising_user_profile_picture
      : null

  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)

  const showImage = Boolean(imageUrl) && failedImageUrl !== imageUrl

  const organiserName = event.organiser_type === 'club'
    ? event.organising_hub_name || 'Club'
    : event.organiser_type === 'individual'
      ? event.organising_user_username
        ? `@${event.organising_user_username}`
        : 'a BYB member'
      : event.external_organiser_name || 'External organiser'

  return (
    <div className="event-card-organiser-row">
      <span
        className="event-card-organiser-avatar"
        data-organiser-type={event.organiser_type}
        aria-hidden="true"
      >
        {showImage ? (
          <img
            src={imageUrl!}
            alt=""
            onError={() => setFailedImageUrl(imageUrl!)}
          />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            focusable="false"
          >
            {event.organiser_type === 'club' ? (
              <>
                <path
                  d="M4 20V8.5L12 4L20 8.5V20H4Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 20V14H15V20M8 10H8.01M12 10H12.01M16 10H16.01"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </>
            ) : event.organiser_type === 'individual' ? (
              <>
                <circle
                  cx="12"
                  cy="8"
                  r="3.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M5 20C5.6 16.5 8.2 14.5 12 14.5S18.4 16.5 19 20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <rect
                  x="4"
                  y="5"
                  width="16"
                  height="15"
                  rx="2"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M8 3V7M16 3V7M4 10H20M8 14H10M14 14H16"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </>
            )}
          </svg>
        )}
      </span>

      <p className="event-card-organiser">
        Organised by <span>{organiserName}</span>
      </p>
    </div>
  )
}

export default function EventCard({
  event,
  onSelect,
  showRegistration = false,
  isAuthenticated = false,
  registrationLoading = false,
  onToggleRegistration,
  compact = false,
  mapHref,
}: EventCardProps) {
  const { date, time } = getEventDateTime(event.starts_at, event.ends_at)

  const [failedCoverUrl, setFailedCoverUrl] = useState<string | null>(null)

  const showCoverImage = Boolean(event.cover_image_url)
    && failedCoverUrl !== event.cover_image_url

  const location =
    event.format === 'online'
      ? 'Online event'
      : [event.venue_name.trim(), event.city.trim()]
          .filter(Boolean)
          .join(', ') || 'Location to be announced'

  return (
    <article
      className={`event-card${compact ? ' event-card-compact' : ''}`}
      aria-labelledby={`event-card-title-${event.id}`}
    >
      <div className="event-card-cover" aria-hidden="true">
        {showCoverImage && (
          <img
            className="event-card-cover-image"
            src={event.cover_image_url}
            alt=""
            onError={() => setFailedCoverUrl(event.cover_image_url)}
          />
        )}

        <span className="event-card-cover-overlay" />

        <span className="event-card-cover-orb event-card-cover-orb-one" />
        <span className="event-card-cover-orb event-card-cover-orb-two" />

        <span className="event-card-cover-label">
          BEYOND YOUR BUBBLE
        </span>

        <span className="event-card-cover-mark">
          BYB
        </span>
      </div>

      <div className="event-card-content">
        <div className="event-card-meta">
          <span
            className="event-card-status"
            data-status={event.status}
          >
            {formatLabel(event.status)}
          </span>

          <span
            className="event-card-status"
            data-status="category"
          >
            {formatLabel(event.category)}
          </span>
        </div>

        <h3
          className="event-card-title"
          id={`event-card-title-${event.id}`}
        >
          {event.title}
        </h3>

        <dl className="event-card-details">
          <div className="event-card-detail">
            <dt>Date</dt>
            <dd>{date}</dd>
          </div>

          {time && (
            <div className="event-card-detail">
              <dt>Time</dt>
              <dd>{time}</dd>
            </div>
          )}

          <div className="event-card-detail">
            <dt>Format</dt>
            <dd>{formatLabel(event.format)}</dd>
          </div>
        </dl>

        <p className="event-card-location">
          <svg
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M16 8.3c0 4.1-6 9.2-6 9.2S4 12.4 4 8.3a6 6 0 1 1 12 0Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle
              cx="10"
              cy="8"
              r="2"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>

          <span>{location}</span>
        </p>

        <OrganiserIdentity event={event} />

        {!onSelect && (
          <div className="event-card-actions">
            <Link
              className="event-card-action"
              to={`/events/${encodeURIComponent(event.id)}`}
              aria-label={`View ${event.title}`}
            >
              View event <span aria-hidden="true">→</span>
            </Link>
            {mapHref && (
              <Link
                className="event-card-action event-card-map-action"
                to={mapHref}
                aria-label={`View ${event.title} on the map`}
              >
                View on map <span aria-hidden="true">↗</span>
              </Link>
            )}
          </div>
        )}

        {showRegistration && (
          isAuthenticated ? (
            <button
              className="event-registration-action"
              type="button"
              disabled={registrationLoading}
              onClick={() => onToggleRegistration?.(event)}
            >
              {registrationLoading
                ? 'Updating…'
                : event.is_registered
                  ? 'Cancel registration'
                  : 'Join event'}
            </button>
          ) : (
            <Link
              className="event-registration-action"
              to="/login"
            >
              Sign in to join
            </Link>
          )
        )}

        {onSelect && (
          <button
            className="event-card-action"
            type="button"
            onClick={() => onSelect(event)}
            aria-label={`View ${event.title}`}
          >
            View event
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </article>
  )
}
