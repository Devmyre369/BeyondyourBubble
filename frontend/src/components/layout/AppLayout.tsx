
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { notificationsApi } from '../../services/notificationsApi'
import GlobalSearchBox from '../../features/search/GlobalSearchBox'
import BackButton from '../navigation/BackButton'
import { getRouteBackFallback } from '../navigation/routeBackFallback'
import Sidebar from './Sidebar'
import RightSidebar from './RightSidebar'
import './app-layout.css'

const mobileNavigation = [
  { label: 'Home', path: '/home', icon: 'home', available: true },
  { label: 'Events', path: '/events', icon: 'events', available: true },
  { label: 'Handshake', path: '/handshakes', icon: 'handshake', available: true },
  { label: 'Profile', path: '/profile', icon: 'profile', available: true },
  { label: 'Moderation', path: '/staff/events/moderation', icon: 'moderation', available: true },
  { label: 'Hub review', path: '/staff/hubs/review', icon: 'hubs', available: true },
] as const

type MobileNavigationIconName =
  (typeof mobileNavigation)[number]['icon']

function MobileNavigationIcon({
  name,
}: {
  name: MobileNavigationIconName
}) {
  return (
    <svg
      className="byb-mobile-nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === 'home' && (
        <>
          <path d="m3 10 9-7 9 7" />
          <path d="M5 9v12h14V9" />
          <path d="M9 21v-7h6v7" />
        </>
      )}
      {name === 'events' && (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4M8 3v4M3 10h18" />
          <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" />
        </>
      )}
      {name === 'hubs' && (
        <>
          <path d="m12 3.5 6.5 3.75v7.5L12 18.5l-6.5-3.75v-7.5L12 3.5Z" />
          <circle cx="12" cy="10" r="1.5" />
          <path d="M12 11.5v3.5m-1.3-2.8-2.4 1.4m5.4-1.4 2.4 1.4" />
        </>
      )}
      {name === 'profile' && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21c.7-3.7 3.2-5.5 7-5.5s6.3 1.8 7 5.5" />
        </>
      )}
      {name === 'handshake' && (
        <>
          <path d="m8.5 12 2.1 2.1a2 2 0 0 0 2.8 0l2.1-2.1" />
          <path d="m3.5 9 3-3h3l2 2 2-2h3l3 3-4 4m-13-4 4 4m-4-4-1.5 1.5 3 3L7 13m13-4 1.5 1.5-3 3L17 13" />
        </>
      )}
      {name === 'moderation' && <path d="m4 20 9-9m-2-2 6-6 4 4-6 6m-7 0 3 3-7 2 2-7Z" />}
    </svg>
  )
}

export default function AppLayout() {
  const { profile, user, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [isMobile, setIsMobile] = useState(() =>
    window.matchMedia('(max-width: 850px)').matches,
  )
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    window.matchMedia('(max-width: 850px)').matches,
  )
  const [isCompactMobile, setIsCompactMobile] = useState(() =>
    window.matchMedia('(max-width: 600px)').matches,
  )
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const mobileSearchToggleButtonRef = useRef<HTMLButtonElement>(null)

  const toggleSidebar = () => {
    setSidebarCollapsed((previous) => !previous)
  }

  const closeMobileSearch = () => {
    setMobileSearchOpen(false)
    window.requestAnimationFrame(() =>
      mobileSearchToggleButtonRef.current?.focus(),
    )
  }

  useEffect(() => {
    const mobileQuery = window.matchMedia('(max-width: 850px)')
    const compactMobileQuery = window.matchMedia('(max-width: 600px)')
    const handleViewportChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches)
      setSidebarCollapsed(event.matches)
      setMobileSidebarOpen(false)
    }
    const handleCompactViewportChange = (event: MediaQueryListEvent) => {
      setIsCompactMobile(event.matches)
      if (!event.matches) setMobileSearchOpen(false)
    }

    mobileQuery.addEventListener('change', handleViewportChange)
    compactMobileQuery.addEventListener('change', handleCompactViewportChange)
    return () => {
      mobileQuery.removeEventListener('change', handleViewportChange)
      compactMobileQuery.removeEventListener(
        'change',
        handleCompactViewportChange,
      )
    }
  }, [])

  useEffect(() => {
    if (!mobileSidebarOpen) return

    const previousBodyOverflow = document.body.style.overflow
    const menuButton = mobileMenuButtonRef.current
    document.body.style.overflow = 'hidden'
    const focusFrame = window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('#byb-main-sidebar .byb-sidebar-toggle')
        ?.focus()
    })
    const handleSidebarKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileSidebarOpen(false)
        return
      }
      if (event.key !== 'Tab') return

      const sidebar = document.getElementById('byb-main-sidebar')
      if (!sidebar) return
      const focusableElements = Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null)
      const firstElement = focusableElements[0]
      const lastElement = focusableElements[focusableElements.length - 1]
      if (!firstElement || !lastElement) return

      if (!sidebar.contains(document.activeElement)) {
        event.preventDefault()
        firstElement.focus()
      } else if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement.focus()
      }
    }
    window.addEventListener('keydown', handleSidebarKeyDown)

    return () => {
      window.removeEventListener('keydown', handleSidebarKeyDown)
      window.cancelAnimationFrame(focusFrame)
      document.body.style.overflow = previousBodyOverflow
      if (menuButton?.isConnected) menuButton.focus()
    }
  }, [mobileSidebarOpen])

  useEffect(() => {
    if (!isAuthenticated) {
      return
    }

    const refreshUnreadCount = () => {
      notificationsApi.getUnreadCount()
        .then(setUnreadNotifications)
        .catch((requestError: unknown) => {
          const status = (
            requestError as { response?: { status?: number } }
          )?.response?.status
          const code = (requestError as { code?: string })?.code

          // An expired session is handled by the shared API interceptor,
          // which clears auth state and sends the user to sign in.
          if (status !== 401 && code !== 'ERR_CANCELED') {
            console.error('Unable to load notification count:', requestError)
          }
        })
    }

    refreshUnreadCount()
    const intervalId = window.setInterval(refreshUnreadCount, 60_000)
    window.addEventListener('byb:notifications-updated', refreshUnreadCount)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('byb:notifications-updated', refreshUnreadCount)
    }
  }, [isAuthenticated, location.pathname])

  const displayedUnreadNotifications = isAuthenticated
    ? unreadNotifications
    : 0

  const searchQuery =
    location.pathname === '/search'
      ? new URLSearchParams(location.search).get('q') || ''
      : ''

  const handleGlobalSearch = (query: string) => {
    const params = new URLSearchParams({
      q: query,
      category: 'all',
      page: '1',
    })
    setMobileSearchOpen(false)
    navigate(`/search?${params.toString()}`)
  }

  const renderNavigationItem = (
    item: (typeof mobileNavigation)[number],
  ) =>
    item.available ? (
      <NavLink
        key={item.path}
        to={item.path}
        className={({ isActive }) =>
          `byb-mobile-nav-item${isActive ? ' active' : ''}`
        }
      >
        {item.icon === 'profile' && profile?.profile_picture ? (
          <img
            className="byb-mobile-profile-avatar"
            src={profile.profile_picture}
            alt=""
          />
        ) : (
          <MobileNavigationIcon name={item.icon} />
        )}
        <span>{item.label}</span>
      </NavLink>
    ) : (
      <button
        key={item.path}
        type="button"
        className="byb-mobile-nav-item disabled"
        title={`${item.label} — Coming soon`}
        aria-label={`${item.label}, coming soon`}
        disabled
      >
        <MobileNavigationIcon name={item.icon} />
        <span>{item.label}</span>
      </button>
    )

  return (
    <div
      className={`byb-app-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}${mobileSidebarOpen ? ' mobile-sidebar-open' : ''}`}
    >
      {mobileSidebarOpen && (
        <button
          type="button"
          className="byb-mobile-sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      <Sidebar
        collapsed={!isMobile && sidebarCollapsed}
        mobile={isMobile}
        mobileOpen={mobileSidebarOpen}
        onToggle={() => {
          if (isMobile) setMobileSidebarOpen(false)
          else toggleSidebar()
        }}
        onNavigate={() => {
          if (isMobile) setMobileSidebarOpen(false)
        }}
      />

      <main className="byb-main-content">
        <header
          className={`byb-create-toolbar${isCompactMobile && mobileSearchOpen ? ' mobile-search-open' : ''}`}
        >
          {isMobile ? (
            <button
              ref={mobileMenuButtonRef}
              type="button"
              className="byb-mobile-menu-button"
              aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-controls="byb-main-sidebar"
              aria-expanded={mobileSidebarOpen}
              onClick={() => {
                setMobileSidebarOpen((previous) => !previous)
              }}
            >
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </button>
          ) : (
            <span
              className="byb-header-spacer byb-header-spacer-left"
              aria-hidden="true"
            />
          )}

          <NavLink
            to="/home"
            className="byb-header-brand"
            aria-label="BYB Home"
          >
            <span className="byb-brand-name">
              BYB<span>.</span>
            </span>
          </NavLink>

          <div className="byb-header-actions">
            <button
              ref={mobileSearchToggleButtonRef}
              type="button"
              className="byb-header-search-toggle"
              aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
              aria-controls="byb-global-search-slot"
              aria-expanded={isCompactMobile && mobileSearchOpen}
              onClick={() => {
                if (mobileSearchOpen) closeMobileSearch()
                else setMobileSearchOpen(true)
              }}
            >
              {mobileSearchOpen ? (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <circle cx="10.8" cy="10.8" r="6.8" />
                  <path d="m16 16 4.5 4.5" />
                </svg>
              )}
            </button>
            <NavLink
              to="/notifications"
              className={({ isActive }) =>
                `byb-header-notifications${isActive ? ' active' : ''}`
              }
              aria-label={`Notifications${displayedUnreadNotifications ? `, ${displayedUnreadNotifications} unread` : ''}`}
              title="Notifications"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M20.8 8.8c0 5.2-8.8 11-8.8 11s-8.8-5.8-8.8-11A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z" />
              </svg>
              {displayedUnreadNotifications > 0 && (
                <span className="byb-notification-badge">
                  {displayedUnreadNotifications > 99 ? '99+' : displayedUnreadNotifications}
                </span>
              )}
            </NavLink>
          </div>

          <div
            id="byb-global-search-slot"
            className={`byb-global-search-slot${isCompactMobile && mobileSearchOpen ? ' is-mobile-search-open' : ''}`}
          >
            <GlobalSearchBox
              key={location.pathname === '/search' ? `search:${searchQuery}` : 'global-search'}
              initialQuery={searchQuery}
              onSearch={handleGlobalSearch}
              mobileExpanded={isCompactMobile ? mobileSearchOpen : undefined}
              onMobileClose={isCompactMobile ? closeMobileSearch : undefined}
            />
          </div>
        </header>
        {location.pathname !== '/home' && (
          <div className="byb-route-back-slot">
            <BackButton
              fallbackTo={getRouteBackFallback(
                location.pathname,
                location.state,
                isAuthenticated,
              )}
            />
          </div>
        )}
        <Outlet />
        <footer className="byb-site-footer">
          <div className="byb-footer-main">
            <div className="byb-footer-brand">
              <NavLink to="/home" className="byb-footer-logo" aria-label="BYB home">BYB</NavLink>
              <p className="byb-footer-name">Beyond Your Bubble</p>
              <p className="byb-footer-tagline">An event-driven social identity.</p>
            </div>

            <div className="byb-footer-links">
              <section className="byb-footer-group" aria-labelledby="footer-explore">
                <h2 id="footer-explore">Explore</h2>
                <NavLink to="/events">Discover Events</NavLink>
                <NavLink to="/clubs">Explore Clubs</NavLink>
                <NavLink to="/home">About BYB</NavLink>
              </section>
              <section className="byb-footer-group" aria-labelledby="footer-community">
                <h2 id="footer-community">Community</h2>
                <span>Community Guidelines</span>
                <span>Safety &amp; Reporting</span>
                <span>Help &amp; Support</span>
              </section>
              <section className="byb-footer-group" aria-labelledby="footer-legal">
                <h2 id="footer-legal">Legal</h2>
                <span>Terms of Service</span>
                <span>Privacy Policy</span>
                <span>Cookie Policy</span>
              </section>
            </div>
          </div>
          <div className="byb-footer-bottom">
            <span>© 2026 Beyond Your Bubble</span>
            <span>A product of IQTHRON</span>
          </div>
        </footer>
      </main>

      <RightSidebar />

      <nav className="byb-mobile-navigation" aria-label="Mobile navigation">
        {mobileNavigation.slice(0, 2).map(renderNavigationItem)}
        <div className="byb-mobile-create-nav-item">
          <NavLink
            to="/create"
            end
            className={({ isActive }) =>
              `byb-mobile-nav-item byb-mobile-create-button${isActive ? ' active' : ''}`
            }
            aria-label="Create BYB Vibe"
          >
            <span className="byb-mobile-create-icon" aria-hidden="true">+</span>
            <span>Create</span>
          </NavLink>
        </div>
        {mobileNavigation
          .slice(2)
          .filter((item) => !item.path.startsWith('/staff/') || user?.is_staff)
          .map(renderNavigationItem)}
      </nav>
    </div>
  )
}
