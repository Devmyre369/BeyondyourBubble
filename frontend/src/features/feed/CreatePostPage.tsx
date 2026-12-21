import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { hubsApi, type HubListItem } from '../../services/hubsApi'
import vibespaceApi, { type EventChoice } from '../../services/vibespaceApi'
import './feed.css'

type ContentType = 'vibe' | 'moment'
type AssociationMode = 'event' | 'club' | 'standalone'

type CreatePostPageProps = {
  initialType?: ContentType
}

export default function CreatePostPage({
  initialType,
}: CreatePostPageProps) {
  const [contentType, setContentType] = useState<ContentType>(
    initialType ?? 'vibe',
  )
  const isVibe = contentType === 'vibe'
  const [events, setEvents] = useState<EventChoice[]>([])
  const [clubs, setClubs] = useState<HubListItem[]>([])
  const [eventsLoading, setEventsLoading] = useState(true)
  const [clubsLoading, setClubsLoading] = useState(true)
  const [selectedEvent, setSelectedEvent] = useState('')
  const [selectedClub, setSelectedClub] = useState('')
  const [associationMode, setAssociationMode] =
    useState<AssociationMode>('standalone')
  const [vibeText, setVibeText] = useState('')
  const [momentImage, setMomentImage] = useState<File | null>(null)
  const [momentCaption, setMomentCaption] = useState('')
  const [error, setError] = useState('')
  const [eventError, setEventError] = useState('')
  const [clubError, setClubError] = useState('')
  const [success, setSuccess] = useState('')
  const [publishing, setPublishing] = useState(false)
  const momentFileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setContentType(initialType ?? 'vibe')
  }, [initialType])

  useEffect(() => {
    let cancelled = false

    const loadEvents = async () => {
      try {
        const choices = await vibespaceApi.getEventChoices()
        if (!cancelled) setEvents(choices)
      } catch {
        if (!cancelled) {
          setEventError(
            'Unable to load Event options. You can still publish without an Event.',
          )
        }
      } finally {
        if (!cancelled) setEventsLoading(false)
      }
    }

    const loadClubs = async () => {
      const choices: HubListItem[] = []
      let page: number | null = 1

      try {
        while (!cancelled && page !== null) {
          const response = await hubsApi.getHubs({
            hub_type: 'college_club',
            page,
          })
          choices.push(...response.results)
          page = response.next
        }

        if (!cancelled) setClubs(choices)
      } catch {
        if (!cancelled) {
          setClubError(
            'Unable to load Club options. You can still publish without a Club.',
          )
        }
      } finally {
        if (!cancelled) setClubsLoading(false)
      }
    }

    void loadEvents()
    void loadClubs()

    return () => {
      cancelled = true
    }
  }, [])

  const handleContentTypeChange = (nextType: ContentType) => {
    if (contentType === 'moment' && nextType === 'vibe') {
      setMomentImage(null)
      if (momentFileInput.current) momentFileInput.current.value = ''
    }

    setContentType(nextType)
    setError('')
    setSuccess('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (isVibe && !vibeText.trim()) {
      setError('Please write something before publishing a Text Vibe.')
      return
    }

    if (!isVibe && !momentImage) {
      setError('Please select an image for your Moment.')
      return
    }

    if (!isVibe && momentImage && momentImage.size > 10 * 1024 * 1024) {
      setError('Image size must not exceed 10 MB.')
      return
    }

    if (associationMode === 'event' && !selectedEvent) {
      setError('Please select an Event or choose another association mode.')
      return
    }

    if (associationMode === 'club' && !selectedClub) {
      setError('Please select a Club or choose another association mode.')
      return
    }

    const eventAssociation =
      associationMode === 'event' ? selectedEvent || null : null
    const hub = associationMode === 'club' ? selectedClub || null : null

    setPublishing(true)

    try {
      if (isVibe) {
        await vibespaceApi.createVibe({
          text: vibeText.trim(),
          event: eventAssociation,
          hub,
        })
        setVibeText('')
        setSuccess('Your Text Vibe has been published.')
      } else if (momentImage) {
        await vibespaceApi.createMoment({
          image: momentImage,
          caption: momentCaption.trim(),
          event: eventAssociation,
          hub,
        })
        setMomentImage(null)
        setMomentCaption('')
        if (momentFileInput.current) momentFileInput.current.value = ''
        setSuccess('Your Moment has been published.')
      }

      setAssociationMode('standalone')
      setSelectedEvent('')
      setSelectedClub('')
    } catch {
      setError(
        `Unable to publish your ${isVibe ? 'Text Vibe' : 'Moment'}. Please try again.`,
      )
    } finally {
      setPublishing(false)
    }
  }

  return (
    <div className="feed-page create-post-page">
      <header className="feed-header">
        <div>
          <h1>Create BYB Vibes</h1>
          <p>Share a Text Vibes and Moments with your community.</p>
        </div>
        <Link className="create-post-back" to="/home">
          Back to feed
        </Link>
      </header>

      <section className="feed-publish" aria-label="Create BYB Vibe">
        {eventError && (
          <p className="feed-publish-message" role="status">
            {eventError}
          </p>
        )}
        {clubError && (
          <p className="feed-publish-message" role="status">
            {clubError}
          </p>
        )}
        {error && (
          <p className="feed-publish-message feed-publish-error" role="alert">
            {error}
          </p>
        )}
        {success && (
          <p
            className="feed-publish-message feed-publish-success"
            role="status"
          >
            {success}
          </p>
        )}

        <form
          className="feed-composer"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <fieldset className="feed-composer-selector">
            <legend>Choose a format</legend>
            <div className="feed-composer-options feed-composer-type-options">
              <label
                className={`feed-composer-option${isVibe ? ' selected' : ''}`}
              >
                <input
                  type="radio"
                  name="content-type"
                  value="vibe"
                  checked={isVibe}
                  onChange={() => handleContentTypeChange('vibe')}
                />
                <span>Text Vibe</span>
              </label>
              <label
                className={`feed-composer-option${!isVibe ? ' selected' : ''}`}
              >
                <input
                  type="radio"
                  name="content-type"
                  value="moment"
                  checked={!isVibe}
                  onChange={() => handleContentTypeChange('moment')}
                />
                <span>Moment</span>
              </label>
            </div>
          </fieldset>

          {isVibe ? (
            <textarea
              value={vibeText}
              onChange={(event) => setVibeText(event.target.value)}
              placeholder="What's happening in your world?"
              maxLength={2000}
              rows={5}
              aria-label="Text Vibe"
              required
            />
          ) : (
            <>
              <label htmlFor="create-moment-image">Select an image</label>
              <input
                ref={momentFileInput}
                id="create-moment-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) =>
                  setMomentImage(event.target.files?.[0] || null)
                }
                required
              />
              {momentImage && (
                <p className="feed-selected-file">
                  Selected: {momentImage.name}
                </p>
              )}
              <textarea
                value={momentCaption}
                onChange={(event) => setMomentCaption(event.target.value)}
                placeholder="Add a caption to this Moment (optional)"
                maxLength={500}
                rows={3}
                aria-label="Moment caption"
              />
            </>
          )}

          <fieldset className="feed-composer-selector">
            <legend>Association</legend>
            <div className="feed-composer-options feed-association-options">
              {(['event', 'club', 'standalone'] as const).map((mode) => (
                <label
                  key={mode}
                  className={`feed-composer-option${associationMode === mode ? ' selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="association-mode"
                    value={mode}
                    checked={associationMode === mode}
                    onChange={() => setAssociationMode(mode)}
                  />
                  <span>
                    {mode === 'event'
                      ? 'Event'
                      : mode === 'club'
                        ? 'Club'
                        : 'Standalone'}
                  </span>
                </label>
              ))}
            </div>

            {associationMode === 'event' && (
              <label className="feed-association-select" htmlFor="create-event">
                Event
                <select
                  id="create-event"
                  value={selectedEvent}
                  onChange={(event) => setSelectedEvent(event.target.value)}
                  aria-label="Event"
                  disabled={eventsLoading}
                >
                  <option value="">
                    {eventsLoading
                      ? 'Loading Events...'
                      : events.length
                        ? 'Select an Event'
                        : 'No eligible Events available'}
                  </option>
                  {events.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {associationMode === 'club' && (
              <label className="feed-association-select" htmlFor="create-club">
                Club
                <select
                  id="create-club"
                  value={selectedClub}
                  onChange={(event) => setSelectedClub(event.target.value)}
                  aria-label="Club"
                  disabled={clubsLoading}
                >
                  <option value="">
                    {clubsLoading
                      ? 'Loading Clubs...'
                      : clubs.length
                        ? 'Select a Club'
                        : 'No eligible Clubs available'}
                  </option>
                  {clubs.map((club) => (
                    <option key={club.id} value={club.id}>
                      {club.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </fieldset>

          <div className="feed-composer-footer">
            <span>
              {isVibe
                ? `${vibeText.length}/2000`
                : `${momentCaption.length}/500`}
            </span>
            <button
              type="submit"
              disabled={
                publishing || (isVibe ? !vibeText.trim() : !momentImage)
              }
            >
              {publishing
                ? isVibe
                  ? 'Publishing...'
                  : 'Uploading...'
                : `Publish ${isVibe ? 'Text Vibe' : 'Moment'}`}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
