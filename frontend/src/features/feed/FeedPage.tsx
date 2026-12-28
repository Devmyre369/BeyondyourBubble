
import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { feedApi, type FeedEntry } from '../../services/feedApi'
import vibespaceApi, {
  type Comment,
  type LikeState,
  type PostCounts,
  type Revibe,
} from '../../services/vibespaceApi'
import PostActionIcon from '../vibespace/components/PostActionIcon'
import FollowButton from '../profile/components/FollowButton'
import UpcomingEventsSection from '../events/components/UpcomingEventsSection'
import FeedClubsSection from './FeedClubsSection'
import './feed.css'

const getKey = (entry: FeedEntry) =>
  `${entry.content_type}:${entry.id}`

type SocialFeedEntry = Omit<FeedEntry, 'content_type'> & {
  content_type: 'vibe' | 'moment'
}

const isSocialFeedEntry = (entry: FeedEntry): entry is SocialFeedEntry =>
  entry.content_type !== 'event'

const createCountsMap = (items: FeedEntry[]): Record<string, PostCounts> =>
  Object.fromEntries(
    items.map((entry) => [
      getKey(entry),
      {
        like_count: entry.like_count,
        comment_count: entry.comment_count,
        revibe_count: entry.revibe_count,
        save_count: entry.save_count,
        share_count: entry.share_count,
      },
    ]),
  )

export default function FeedPage() {
  const { user, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [entries, setEntries] = useState<FeedEntry[]>([])
  const [nextPage, setNextPage] = useState<number | null>(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [likes, setLikes] = useState<Record<string, LikeState>>({})
  const [likeLoading, setLikeLoading] = useState<Record<string, boolean>>({})
  const [revibes, setRevibes] = useState<Record<string, Revibe | null>>({})
  const [revibeLoading, setRevibeLoading] = useState<Record<string, boolean>>({})
  const [savedItems, setSavedItems] = useState<Record<string, string>>({})
  const [saveLoading, setSaveLoading] = useState<Record<string, boolean>>({})
  const [comments, setComments] = useState<Record<string, Comment[]>>({})
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({})
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({})
  const [replyingTo, setReplyingTo] = useState<Record<string, boolean>>({})
  const [commentLoading, setCommentLoading] = useState<Record<string, boolean>>({})
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({})
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({})
  const [actionError, setActionError] = useState('')
  const [counts, setCounts] = useState<Record<string, PostCounts>>({})

  const applyFeedResponse = useCallback((
    response: Awaited<ReturnType<typeof feedApi.getFeed>>,
    append = false,
  ) => {
    setEntries((previous) =>
      append
        ? Array.from(
            new Map(
              [...previous, ...response.results].map((entry) => [getKey(entry), entry]),
            ).values(),
          )
        : response.results,
    )
    setCounts((previous) =>
      append
        ? { ...previous, ...createCountsMap(response.results) }
        : createCountsMap(response.results),
    )
    setNextPage(response.next)
  }, [])

  const loadFeed = useCallback(async (page: number, append = false) => {
    try {
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }

      setError('')

      const response = await feedApi.getFeed(page)

      applyFeedResponse(response, append)
    } catch (err) {
      console.error('Feed loading failed:', err)
      setError('Unable to load your feed. Please try again.')
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [applyFeedResponse])

  useEffect(() => {
    let active = true

    const loadInitialFeed = async () => {
      try {
        const response = await feedApi.getFeed(1)
        if (!active) return
        applyFeedResponse(response)
      } catch (err) {
        if (!active) return
        console.error('Feed loading failed:', err)
        setError('Unable to load your feed. Please try again.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadInitialFeed()

    return () => {
      active = false
    }
  }, [applyFeedResponse])

  useEffect(() => {
    const posts = entries.filter(isSocialFeedEntry)
    if (!isAuthenticated || posts.length === 0) return

    let cancelled = false

    const loadInteractions = async () => {
      try {
        const savedData = await vibespaceApi.getSavedContent()
        if (cancelled) return

        const savedMap: Record<string, string> = {}
        savedData.forEach((item) => {
          if (item.vibe) savedMap[`vibe:${item.vibe}`] = item.id
          if (item.moment) savedMap[`moment:${item.moment}`] = item.id
        })
        setSavedItems(savedMap)
      } catch {
        if (!cancelled) {
          setActionError('Unable to load saved post states.')
        }
      }

      const results = await Promise.all(
        posts.map(async (entry) => {
          const [likeResult, revibeResult] = await Promise.allSettled([
            vibespaceApi.getLikeState(entry.content_type, entry.id),
            entry.content_type === 'vibe'
              ? vibespaceApi.getVibeRevibe(entry.id)
              : vibespaceApi.getMomentRevibe(entry.id),
          ])

          return {
            key: getKey(entry),
            like:
              likeResult.status === 'fulfilled'
                ? likeResult.value
                : null,
            revibe:
              revibeResult.status === 'fulfilled'
                ? revibeResult.value
                : null,
            likeFailed: likeResult.status === 'rejected',
          }
        }),
      )

      if (cancelled) return

      const likeMap: Record<string, LikeState> = {}
      const revibeMap: Record<string, Revibe | null> = {}
      results.forEach((result) => {
        if (result.like) likeMap[result.key] = result.like
        revibeMap[result.key] = result.revibe
      })
      if (results.some((result) => result.likeFailed)) {
        setActionError('Unable to load Like states. Try again later.')
      }
      setLikes(likeMap)
      setRevibes(revibeMap)
      setCounts((previous) => {
        const next = { ...previous }
        results.forEach((result) => {
          if (result.like && next[result.key]) {
            next[result.key] = {
              ...next[result.key],
              like_count: result.like.like_count,
            }
          }
        })
        return next
      })
    }

    void loadInteractions()

    return () => {
      cancelled = true
    }
  }, [entries, isAuthenticated])

  const handleLike = async (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const key = getKey(entry)
    setLikeLoading((previous) => ({ ...previous, [key]: true }))

    try {
      const updated = likes[key]?.liked
        ? await vibespaceApi.unlikeContent(entry.content_type, entry.id)
        : await vibespaceApi.likeContent(entry.content_type, entry.id)
      setLikes((previous) => ({ ...previous, [key]: updated }))
      setCounts((previous) => ({
        ...previous,
        [key]: {
          ...(previous[key] || entry),
          like_count: updated.like_count,
        },
      }))
    } catch {
      setActionError('Unable to update your Like. Please try again.')
    } finally {
      setLikeLoading((previous) => ({ ...previous, [key]: false }))
    }
  }

  const handleRevibe = async (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const key = getKey(entry)
    const hadRevibe = Boolean(revibes[key])
    setRevibeLoading((previous) => ({ ...previous, [key]: true }))

    try {
      if (revibes[key]) {
        await (entry.content_type === 'vibe'
          ? vibespaceApi.removeVibeRevibe(entry.id)
          : vibespaceApi.removeMomentRevibe(entry.id))
        setRevibes((previous) => ({ ...previous, [key]: null }))
      } else {
        const revibe =
          entry.content_type === 'vibe'
            ? await vibespaceApi.revibeVibe(entry.id, {
                revibe_type: 'direct',
              })
            : await vibespaceApi.revibeMoment(entry.id, {
                revibe_type: 'direct',
              })
        setRevibes((previous) => ({ ...previous, [key]: revibe }))
      }
      setCounts((previous) => ({
        ...previous,
        [key]: {
          ...(previous[key] || entry),
          revibe_count: Math.max(
            0,
            (previous[key]?.revibe_count ?? entry.revibe_count) +
              (hadRevibe ? -1 : 1),
          ),
        },
      }))
    } catch {
      setActionError('Unable to update your Revibe. Please try again.')
    } finally {
      setRevibeLoading((previous) => ({ ...previous, [key]: false }))
    }
  }

  const handleSave = async (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const key = getKey(entry)
    const wasSaved = Boolean(savedItems[key])
    setSaveLoading((previous) => ({ ...previous, [key]: true }))

    try {
      const savedId = savedItems[key]
      if (savedId) {
        await vibespaceApi.removeSavedContent(savedId)
        setSavedItems((previous) => {
          const next = { ...previous }
          delete next[key]
          return next
        })
      } else {
        const saved =
          entry.content_type === 'vibe'
            ? await vibespaceApi.saveVibe(entry.id)
            : await vibespaceApi.saveMoment(entry.id)
        setSavedItems((previous) => ({ ...previous, [key]: saved.id }))
      }
      setCounts((previous) => ({
        ...previous,
        [key]: {
          ...(previous[key] || entry),
          save_count: Math.max(
            0,
            (previous[key]?.save_count ?? entry.save_count) +
              (wasSaved ? -1 : 1),
          ),
        },
      }))
    } catch {
      setActionError('Unable to update your saved posts. Please try again.')
    } finally {
      setSaveLoading((previous) => ({ ...previous, [key]: false }))
    }
  }

  const toggleComments = async (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const key = getKey(entry)
    const opening = !openComments[key]
    setOpenComments((previous) => ({ ...previous, [key]: opening }))
    if (!opening || comments[key]) return

    setCommentLoading((previous) => ({ ...previous, [key]: true }))
    try {
      const data =
        entry.content_type === 'vibe'
          ? await vibespaceApi.getVibeComments(entry.id)
          : await vibespaceApi.getMomentComments(entry.id)
      setComments((previous) => ({ ...previous, [key]: data }))
    } catch {
      setActionError('Unable to load comments. Please try again.')
    } finally {
      setCommentLoading((previous) => ({ ...previous, [key]: false }))
    }
  }

  const handleCommentSubmit = async (
    event: FormEvent<HTMLFormElement>,
    entry: FeedEntry,
    parentId?: string,
  ) => {
    event.preventDefault()
    if (!isSocialFeedEntry(entry)) return
    const key = getKey(entry)
    const text = (parentId ? replyInputs[parentId] : commentInputs[key])?.trim()
    if (!text) return

    setCommentSubmitting((previous) => ({ ...previous, [key]: true }))
    try {
      const comment =
        entry.content_type === 'vibe'
          ? await vibespaceApi.createVibeComment(entry.id, text, parentId)
          : await vibespaceApi.createMomentComment(entry.id, text, parentId)
      setComments((previous) => ({
        ...previous,
        [key]: [...(previous[key] || []), comment],
      }))
      if (parentId) {
        setReplyInputs((previous) => ({ ...previous, [parentId]: '' }))
        setReplyingTo((previous) => ({ ...previous, [parentId]: false }))
      } else {
        setCommentInputs((previous) => ({ ...previous, [key]: '' }))
      }
      setCounts((previous) => ({
        ...previous,
        [key]: {
          ...(previous[key] || entry),
          comment_count:
            (previous[key]?.comment_count ?? entry.comment_count) + 1,
        },
      }))
    } catch {
      setActionError('Unable to publish your comment. Please try again.')
    } finally {
      setCommentSubmitting((previous) => ({ ...previous, [key]: false }))
    }
  }

  const handleShare = async (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const url = `${window.location.origin}${window.location.pathname}#${entry.content_type}-${entry.id}`
    let shared = false

    try {
      if (navigator.share) {
        await navigator.share({
          title: entry.content_type === 'vibe' ? 'BYB Vibe' : 'BYB Moment',
          url,
        })
        shared = true
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url)
        shared = true
      } else {
        setActionError('Sharing is not supported by this browser.')
      }
      if (shared) {
        const result = await vibespaceApi.shareContent(
          entry.content_type,
          entry.id,
        )
        setCounts((previous) => ({
          ...previous,
          [getKey(entry)]: {
            ...(previous[getKey(entry)] || entry),
            share_count: result.share_count,
          },
        }))
      }
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name === 'AbortError') {
        return
      }
      setActionError('Unable to share this post.')
    }
  }

  const goToDelete = (entry: FeedEntry) => {
    if (!isSocialFeedEntry(entry)) return
    const post = {
      contentType: entry.content_type,
      text: entry.content_type === 'vibe' ? entry.content_text : undefined,
      caption:
        entry.content_type === 'moment' ? entry.content_text : undefined,
      image_url:
        entry.content_type === 'moment' ? entry.image_url : undefined,
      event_title: entry.event_title,
      created_at: entry.created_at,
    }

    navigate(`/delete/${entry.content_type}/${entry.id}`, {
      state: { post, returnTo: '/home' },
    })
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  }

  const formatEventDate = (date: string | null) => {
    if (!date) return 'Date to be announced'
    const parsed = new Date(date)
    if (Number.isNaN(parsed.getTime())) return 'Date to be announced'
    return parsed.toLocaleString('en-IN', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
      hour: 'numeric', minute: '2-digit',
    })
  }

  return (
    <div className="feed-page">
      <header className="feed-header">
        <div className="feed-search-intro">
          <span className="feed-search-eyebrow">DISCOVER BYB</span>
          <h1>Find what moves you.</h1>
          <p>Find people, posts, Vibes, events, and Clubs using the search above.</p>
        </div>
        <button
          className="feed-refresh"
          type="button"
          onClick={() => void loadFeed(1)}
          disabled={loading || loadingMore}
        >
          Refresh feed
        </button>
      </header>

      <section
        className="feed-publish feed-home-publish"
        aria-label="Publish to your feed"
      >
        <div className="feed-publish-heading">
          <div>
            <h2>Share your experience</h2>
            <p>Publish a thought or capture a moment.</p>
          </div>
          <div className="feed-publish-actions">
            <button
              type="button"
              onClick={() => navigate('/create')}
            >
              Create BYB Vibes
            </button>
          </div>
        </div>
      </section>

      <FeedClubsSection />

      <UpcomingEventsSection />

      {actionError && (
        <p className="feed-action-error" role="alert">
          {actionError}
        </p>
      )}

      {loading && (
        <div className="feed-skeleton-list" aria-label="Loading feed" aria-live="polite">
          {[0, 1, 2].map((item) => (
            <div className="feed-skeleton" key={item}>
              <div className="feed-skeleton-heading"><span /><div><i /><i /></div></div>
              <i className="feed-skeleton-line" />
              <i className="feed-skeleton-line short" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="feed-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => loadFeed(1)}>
            Try again
          </button>
        </div>
      )}

      {!loading && !error && entries.length === 0 && (
        <div className="feed-empty">
          <h2>Your feed starts here.</h2>
          <p>
            Events, Vibes and Moments shared by the BYB community will appear here.
          </p>
        </div>
      )}

      {!loading && entries.length > 0 && (
        <section className="feed-list" aria-label="Your BYB feed">
          {entries.map((entry) => {
            const key = getKey(entry)
            const postCounts = counts[key] || entry

            return (
            <article
              className="feed-card"
              key={key}
            >
              <div className="feed-card-header">
                {entry.author_profile_picture ? (
                  <img
                    className="feed-avatar"
                    src={entry.author_profile_picture}
                    alt={`${entry.author_username}'s profile`}
                  />
                ) : (
                  <div
                    className="feed-avatar feed-avatar-placeholder"
                    aria-hidden="true"
                  >
                    {entry.author_username.charAt(0).toUpperCase()}
                  </div>
                )}

                <div className="feed-author-info">
                  <Link
                    to={
                      entry.author_username === user?.username
                        ? '/profile'
                        : `/users/${encodeURIComponent(entry.author_username)}`
                    }
                  >
                    {`${entry.author_first_name} ${entry.author_last_name}`.trim() ||
                      entry.author_username}
                  </Link>
                  <span>{formatDate(entry.created_at)}</span>
                </div>

                <span className={`feed-content-type type-${entry.content_type}`}>
                  {entry.content_type.toUpperCase()}
                </span>
                {entry.content_type !== 'event' && (
                  <FollowButton
                    username={entry.author_username}
                    initialFollowing={entry.is_following}
                    className="feed-author-follow"
                  />
                )}
              </div>

              {entry.content_type === 'event' ? (
                <div className="feed-event-card">
                  {entry.event_cover_image_url ? (
                    <img
                      className="feed-event-cover"
                      src={entry.event_cover_image_url}
                      alt=""
                      loading="lazy"
                    />
                  ) : <div className="feed-event-cover-fallback">BYB EVENT</div>}
                  <div className="feed-event-card-body">
                    {entry.event_hub_id && (
                      <Link className="feed-event-hub" to={`/clubs/${entry.event_hub_id}`}>
                        {entry.event_hub_name}
                      </Link>
                    )}
                    {!entry.event_hub_id && entry.event_organiser_username && (
                      <Link className="feed-event-hub" to={`/users/${encodeURIComponent(entry.event_organiser_username)}`}>
                        @{entry.event_organiser_username}
                      </Link>
                    )}
                    {entry.event_external_organiser_name && <p>Organised by {entry.event_external_organiser_name}</p>}
                    <h2>{entry.event_title}</h2>
                    <div className="feed-event-details">
                      <span>{formatEventDate(entry.event_starts_at)}</span>
                      <span>{[entry.event_venue, entry.event_city].filter(Boolean).join(', ')}</span>
                      <span>{[entry.event_category, entry.event_format].filter(Boolean).join(' · ')}</span>
                    </div>
                    {entry.content_text && <p>{entry.content_text}</p>}
                    <Link className="feed-event-link" to={`/events/${encodeURIComponent(entry.event_id || entry.id)}`}>
                      View event details <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </div>
              ) : entry.event_title && (
                <div className="feed-event">
                  <span>{entry.event_relationship_kind === 'announcement' ? 'EVENT ANNOUNCEMENT' : 'RELATED EVENT'}</span>
                  <Link to={`/events/${encodeURIComponent(entry.event_id || '')}`}>
                    {entry.event_title}
                  </Link>
                </div>
              )}

              {entry.content_type === 'vibe' && entry.content_text && (
                <Link className="feed-content-permalink" to={entry.author_username === user?.username ? '/profile' : `/users/${encodeURIComponent(entry.author_username)}`}>
                  <div className="feed-vibe-content">{entry.content_text}</div>
                </Link>
              )}

              {entry.content_type === 'moment' && (
                <Link className="feed-content-permalink" to={entry.author_username === user?.username ? '/profile' : `/users/${encodeURIComponent(entry.author_username)}`}>
                <div className="feed-moment-content">
                  {entry.image_url && (
                    <img
                      className="feed-moment-image"
                      src={entry.image_url}
                      alt={entry.content_text || 'BYB Moment'}
                      loading="lazy"
                    />
                  )}

                  {entry.content_text && (
                    <p>{entry.content_text}</p>
                  )}
                </div>
                </Link>
              )}

              {entry.content_type !== 'event' && <>
              <div className="feed-post-actions">
                <button
                  type="button"
                  className={likes[key]?.liked ? 'active' : ''}
                  disabled={likeLoading[key]}
                  aria-label={`Like; ${postCounts.like_count} total likes`}
                  title={`${postCounts.like_count} likes`}
                  aria-pressed={Boolean(likes[key]?.liked)}
                  onClick={() => void handleLike(entry)}
                >
                  <PostActionIcon
                    name="like"
                    active={likes[key]?.liked}
                  />
                  <span>{postCounts.like_count}</span>
                </button>
                <button
                  type="button"
                  className={openComments[key] ? 'active' : ''}
                  aria-label={`Comments; ${postCounts.comment_count} total`}
                  title={`${postCounts.comment_count} comments`}
                  aria-expanded={Boolean(openComments[key])}
                  onClick={() => void toggleComments(entry)}
                >
                  <PostActionIcon name="comment" />
                  <span>{postCounts.comment_count}</span>
                </button>
                {isAuthenticated && (
                  <>
                    <button
                      type="button"
                      className={revibes[key] ? 'active' : ''}
                      disabled={revibeLoading[key]}
                      aria-label={`Revibe; ${postCounts.revibe_count} total`}
                      title={`${postCounts.revibe_count} Revibes`}
                      aria-pressed={Boolean(revibes[key])}
                      onClick={() => void handleRevibe(entry)}
                    >
                      <PostActionIcon name="revibe" />
                      <span>{postCounts.revibe_count}</span>
                    </button>
                    <button
                      type="button"
                      className={savedItems[key] ? 'active' : ''}
                      disabled={saveLoading[key]}
                      aria-label={`Save; ${postCounts.save_count} total saves`}
                      title={`${postCounts.save_count} saves`}
                      aria-pressed={Boolean(savedItems[key])}
                      onClick={() => void handleSave(entry)}
                    >
                      <PostActionIcon name="save" />
                      <span>{postCounts.save_count}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label={`Share; ${postCounts.share_count} total shares`}
                  title={`${postCounts.share_count} shares`}
                  onClick={() => void handleShare(entry)}
                >
                  <PostActionIcon name="share" />
                  <span>{postCounts.share_count}</span>
                </button>
                {entry.author_username === user?.username && (
                  <button
                    type="button"
                    className="feed-delete-action"
                    aria-label={`Delete this ${entry.content_type}`}
                    onClick={() => goToDelete(entry)}
                  >
                    <PostActionIcon name="delete" />
                  </button>
                )}
              </div>

              {openComments[getKey(entry)] && (
                <div className="feed-comments">
                  {commentLoading[getKey(entry)] ? (
                    <p className="feed-comments-empty">Loading comments...</p>
                  ) : comments[getKey(entry)]?.length ? (
                    comments[getKey(entry)]
                      .filter((comment) => !comment.reply_to)
                      .map((comment) => (
                        <div className="feed-comment" key={comment.id}>
                          <strong>@{comment.author_username}</strong>
                          <p>{comment.text}</p>
                          {comments[getKey(entry)]
                            .filter((reply) => reply.reply_to === comment.id)
                            .map((reply) => (
                              <div className="feed-comment-reply" key={reply.id}>
                                <strong>@{reply.author_username}</strong><p>{reply.text}</p>
                              </div>
                            ))}
                          {isAuthenticated && <button className="feed-reply-toggle" type="button" onClick={() => setReplyingTo((previous) => ({ ...previous, [comment.id]: !previous[comment.id] }))}>Reply</button>}
                          {replyingTo[comment.id] && <form className="feed-comment-form" onSubmit={(event) => void handleCommentSubmit(event, entry, comment.id)}><input value={replyInputs[comment.id] || ''} onChange={(event) => setReplyInputs((previous) => ({ ...previous, [comment.id]: event.target.value }))} maxLength={1000} placeholder={`Reply to @${comment.author_username}...`} aria-label="Write a reply" required /><button type="submit" disabled={commentSubmitting[getKey(entry)] || !replyInputs[comment.id]?.trim()}>{commentSubmitting[getKey(entry)] ? 'Posting...' : 'Reply'}</button></form>}
                        </div>
                      ))
                  ) : (
                    <p className="feed-comments-empty">No comments yet.</p>
                  )}

                  {isAuthenticated && (
                    <form
                      className="feed-comment-form"
                      onSubmit={(event) =>
                        void handleCommentSubmit(event, entry)
                      }
                    >
                      <input
                        value={commentInputs[getKey(entry)] || ''}
                        onChange={(event) =>
                          setCommentInputs((previous) => ({
                            ...previous,
                            [getKey(entry)]: event.target.value,
                          }))
                        }
                        maxLength={1000}
                        placeholder="Write a comment..."
                        aria-label="Write a comment"
                        required
                      />
                      <button
                        type="submit"
                        disabled={
                          commentSubmitting[getKey(entry)] ||
                          !commentInputs[getKey(entry)]?.trim()
                        }
                      >
                        {commentSubmitting[getKey(entry)]
                          ? 'Posting...'
                          : 'Post'}
                      </button>
                    </form>
                  )}
                </div>
              )}
              </>}
            </article>
            )
          })}
        </section>
      )}

      {!loading && !error && nextPage !== null && (
        <div className="feed-load-more">
          <button
            type="button"
            onClick={() => loadFeed(nextPage, true)}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading...' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  )
}
