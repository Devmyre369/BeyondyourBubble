import { useState } from 'react'

type ShareFeedback =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string }
  | null

export default function ShareProfileButton({
  username,
  displayName,
}: {
  username: string
  displayName: string
}) {
  const [sharing, setSharing] = useState(false)
  const [feedback, setFeedback] = useState<ShareFeedback>(null)

  const shareProfile = async () => {
    const url = `${window.location.origin}/users/${encodeURIComponent(username)}`
    setSharing(true)
    setFeedback(null)

    try {
      if (navigator.share) {
        await navigator.share({
          title: `${displayName} | Beyond Your Bubble`,
          url,
        })
        setFeedback({ kind: 'success', message: 'Profile shared.' })
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        setFeedback({ kind: 'success', message: 'Profile link copied.' })
      } else {
        setFeedback({
          kind: 'error',
          message: 'Sharing is not supported by this browser.',
        })
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') return

      console.error('Unable to share profile:', error)
      setFeedback({
        kind: 'error',
        message: 'Unable to share this profile. Please try again.',
      })
    } finally {
      setSharing(false)
    }
  }

  return (
    <>
      <button
        className="vibespace-action-secondary"
        type="button"
        onClick={() => void shareProfile()}
        disabled={sharing}
        aria-label="Share profile"
      >
        {sharing ? 'Sharing...' : 'Share Profile'}
      </button>
      {feedback && (
        <span
          className={`vibespace-share-feedback ${feedback.kind}`}
          role={feedback.kind === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </span>
      )}
    </>
  )
}
