
import { useEffect, useState } from 'react'
import { Fragment } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { hubsApi, type HubListItem } from '../../services/hubsApi'
import NavigationIcon, { type NavigationIconName } from './NavigationIcon'

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
  onNavigate: () => void
  mobile: boolean
  mobileOpen: boolean
}

const navigationItems = [
  { label: 'Home', path: '/home', icon: 'home', available: true },
  { label: 'BYB Map', path: '/map', icon: 'map', available: true },
  { label: 'Notifications', path: '/notifications', icon: 'bell', available: true },
  { label: 'Handshakes', path: '/handshakes', icon: 'handshake', available: true },
  { label: 'My Events', path: '/my/events', icon: 'events', available: true },
  { label: 'Clubs', path: '/clubs', icon: 'clubs', available: true },
  { label: 'Saved', path: '/saved', icon: '\u2661', available: true },
]

const informationItems = [
  { label: 'About', path: '/about', icon: '\u24D8' },
  { label: 'Community', path: '/community-guidelines', icon: '\u2637' },
  { label: 'Help & Support', path: '/help', icon: '?' },
  { label: 'Contact', path: '/contact', icon: '\u2709' },
  { label: 'Legal', path: '/terms', icon: '\u00A7' },
]

const navigationIconNames: ReadonlySet<string> = new Set([
  'home',
  'search',
  'handshake',
  'profile',
  'events',
  'map',
  'discover',
  'clubs',
  'bell',
])

function isNavigationIconName(
  name: string,
): name is NavigationIconName {
  return navigationIconNames.has(name)
}

export default function Sidebar({
  collapsed,
  onToggle,
  onNavigate,
  mobile,
  mobileOpen,
}: SidebarProps) {
  const { user, profile } = useAuth()
  const location = useLocation()
  const [clubs, setClubs] = useState<HubListItem[]>([])
  const [clubsForUsername, setClubsForUsername] = useState('')
  const [clubsOpen, setClubsOpen] = useState(false)
  const [eventsOpen, setEventsOpen] = useState(false)

  const displayName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim()
    : user?.username || 'BYB Member'

  const username = profile?.username || user?.username || ''
  const visibleClubs = clubsForUsername === username ? clubs : []

  useEffect(() => {
    if (!username) return

    let cancelled = false

    Promise.all([
      hubsApi.getProfileClubs(username, 'joined'),
      hubsApi.getProfileClubs(username, 'created'),
    ])
      .then(([joined, created]) => {
        if (cancelled) return

        const uniqueClubs = new Map<string, HubListItem>()

        ;[...joined.results, ...created.results].forEach((club) => {
          uniqueClubs.set(club.id, club)
        })

        setClubs([...uniqueClubs.values()])
        setClubsForUsername(username)
      })
      .catch(() => {
        if (!cancelled) {
          setClubs([])
          setClubsForUsername(username)
        }
      })

    return () => {
      cancelled = true
    }
  }, [username])

  return (
    <aside
      id="byb-main-sidebar"
      className={`byb-sidebar${collapsed ? ' collapsed' : ''}`}
      aria-label="Main sidebar"
      role={mobileOpen ? 'dialog' : undefined}
      aria-modal={mobileOpen || undefined}
    >
      <div className="byb-sidebar-top">
        <NavLink to="/home" className="byb-brand" aria-label="BYB Home">
          <img
            className="byb-brand-mark"
            src="/images/byb-splash-logo.png"
            alt="BYB"
          />
          <span className="byb-brand-name">
            BYB<span>.</span>
          </span>
        </NavLink>

        <button
          type="button"
          className="byb-sidebar-toggle"
          onClick={onToggle}
          aria-label={
            mobile
              ? 'Close navigation menu'
              : collapsed
                ? 'Expand sidebar'
                : 'Collapse sidebar'
          }
          aria-expanded={mobile ? mobileOpen : !collapsed}
          title={
            mobile
              ? 'Close navigation menu'
              : collapsed
                ? 'Expand sidebar'
                : 'Collapse sidebar'
          }
        >
          {mobile
            ? mobileOpen
              ? '\u00AB'
              : '\u00BB'
            : collapsed
              ? '\u00BB'
              : '\u00AB'}
        </button>
      </div>

      <div className="byb-sidebar-scroll">
        <div className="byb-sidebar-section">
          <span className="byb-sidebar-label">MENU</span>

          <nav className="byb-navigation" aria-label="Main navigation">
            {(user?.is_staff
              ? [
                  ...navigationItems,
                  {
                    label: 'Event moderation',
                    path: '/staff/events/moderation',
                    icon: '\u2692',
                    available: true,
                  },
                  {
                    label: 'Hub review',
                    path: '/staff/hubs/review',
                    icon: '\u25C8',
                    available: true,
                  },
                ]
              : navigationItems
            ).map((item) =>
              item.available ? (
                <Fragment key={item.path}>
                  <NavLink
                    to={item.path}
                    title={item.label}
                    aria-label={item.label}
                    className={({ isActive }) =>
                      `byb-nav-item${isActive ? ' active' : ''}`
                    }
                    onClick={onNavigate}
                  >
                    <span className="byb-nav-icon" aria-hidden="true">
                      {isNavigationIconName(item.icon) ? (
                        <NavigationIcon
                          name={item.icon}
                          className="byb-sidebar-nav-icon"
                        />
                      ) : (
                        item.icon
                      )}
                    </span>

                    <span className="byb-nav-text">{item.label}</span>
                  </NavLink>

                  {item.label === 'My Events' && (
                    <div className="byb-event-shortcuts">
                      <button
                        type="button"
                        className={`byb-nav-item byb-event-shortcuts-toggle${eventsOpen ? ' active' : ''}`}
                        aria-expanded={eventsOpen}
                        aria-controls="byb-event-shortcuts-list"
                        onClick={() => setEventsOpen((open) => !open)}
                        title="Event sections"
                      >
                        <span className="byb-nav-icon" aria-hidden="true">
                          ◷
                        </span>
                        <span className="byb-nav-text">Event sections</span>
                        <span
                          className="byb-your-clubs-chevron"
                          aria-hidden="true"
                        >
                          {eventsOpen ? '⌃' : '⌄'}
                        </span>
                      </button>

                      {eventsOpen && (
                        <div
                          id="byb-event-shortcuts-list"
                          className="byb-your-clubs-list"
                        >
                          {[
                            { label: 'Happening', view: 'happening' },
                            { label: 'Coming', view: 'scheduled' },
                            { label: 'Ended', view: 'ended' },
                          ].map((section) => (
                            <NavLink
                              key={section.view}
                              to={`/my/events?view=${section.view}`}
                              className={`byb-your-club-link${
                                location.pathname === '/my/events' &&
                                new URLSearchParams(location.search).get('view') === section.view
                                  ? ' active'
                                  : ''
                              }`}
                              title={section.label}
                              onClick={onNavigate}
                            >
                              <span
                                className="byb-your-club-mark"
                                aria-hidden="true"
                              >
                                ◦
                              </span>
                              <span>{section.label}</span>
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {item.label === 'Clubs' && (
                    <div className="byb-your-clubs">
                      <button
                        type="button"
                        className={`byb-nav-item byb-your-clubs-toggle${clubsOpen ? ' active' : ''}`}
                        aria-expanded={clubsOpen}
                        aria-controls="byb-your-clubs-list"
                        onClick={() => setClubsOpen((open) => !open)}
                        title="My clubs"
                      >
                        <span className="byb-nav-icon" aria-hidden="true">
                          <NavigationIcon
                            name="clubs"
                            className="byb-sidebar-nav-icon"
                          />
                        </span>
                        <span className="byb-nav-text">My clubs</span>
                        <span
                          className="byb-your-clubs-chevron"
                          aria-hidden="true"
                        >
                          {clubsOpen ? '⌃' : '⌄'}
                        </span>
                      </button>

                      {clubsOpen && (
                        <div
                          id="byb-your-clubs-list"
                          className="byb-your-clubs-list"
                        >
                          {visibleClubs.length ? (
                            visibleClubs.map((club) => (
                              <NavLink
                                key={club.id}
                                to={`/clubs/${encodeURIComponent(club.id)}`}
                                className={({ isActive }) =>
                                  `byb-your-club-link${isActive ? ' active' : ''}`
                                }
                                title={club.name}
                                onClick={onNavigate}
                              >
                                {club.logo ? (
                                  <img src={club.logo} alt="" />
                                ) : (
                                  <span
                                    className="byb-your-club-mark"
                                    aria-hidden="true"
                                  >
                                    ◈
                                  </span>
                                )}
                                <span>{club.name}</span>
                              </NavLink>
                            ))
                          ) : (
                            <span className="byb-your-clubs-empty">
                              No clubs yet
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </Fragment>
              ) : (
                <div
                  key={item.path}
                  className="byb-nav-item disabled"
                  aria-disabled="true"
                  title={`${item.label} — Coming soon`}
                >
                  <span className="byb-nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="byb-nav-text">{item.label}</span>
                  <span className="byb-nav-soon">Soon</span>
                </div>
              ),
            )}
          </nav>
        </div>

        <div className="byb-sidebar-section">
          <nav
            className="byb-navigation"
            aria-label="Information navigation"
          >
            {informationItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                title={item.label}
                aria-label={item.label}
                className={({ isActive }) =>
                  `byb-nav-item${isActive ? ' active' : ''}`
                }
                onClick={onNavigate}
              >
                <span className="byb-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="byb-nav-text">{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </div>

      <div className="byb-sidebar-bottom">
        <span className="byb-sidebar-label">YOUR SPACE</span>

        <NavLink
          to="/profile"
          title={displayName}
          aria-label={`Open profile for ${displayName}`}
          className={({ isActive }) =>
            `byb-profile-link${isActive ? ' active' : ''}`
          }
          onClick={onNavigate}
        >
          {profile?.profile_picture ? (
            <img
              src={profile.profile_picture}
              alt=""
              className="byb-sidebar-avatar"
            />
          ) : (
            <span className="byb-sidebar-avatar byb-sidebar-avatar-placeholder">
              {displayName.charAt(0).toUpperCase()}
            </span>
          )}

          <span className="byb-sidebar-user-info">
            <strong>{displayName}</strong>
            <span>@{username}</span>
          </span>
        </NavLink>

        <NavLink
          to="/settings"
          title="Settings"
          aria-label="Settings"
          className={({ isActive }) =>
            `byb-nav-item${isActive ? ' active' : ''}`
          }
          onClick={onNavigate}
        >
          <span className="byb-nav-icon" aria-hidden="true">
            {'\u2699'}
          </span>
          <span className="byb-nav-text">Settings</span>
        </NavLink>
      </div>
    </aside>
  )
}
