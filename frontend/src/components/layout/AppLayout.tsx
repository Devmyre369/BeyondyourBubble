
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { notificationsApi } from '../../services/notificationsApi'
import GlobalSearchBox from '../../features/search/GlobalSearchBox'
import {
  EVENT_CATEGORIES,
  getEventsCategoryFromSearch,
  getEventsCategoryNavigationLocation,
} from '../../features/events/eventsListingState'
import Sidebar from './Sidebar'
import RightSidebar from './RightSidebar'
import './app-layout.css'

const mobileNavigation = [
  { label: 'Home', path: '/home', icon: 'home', available: true },
  { label: 'Search', path: '/search', icon: 'search', available: true },
  { label: 'Handshakes', path: '/handshakes', icon: 'handshakes', available: true },
  { label: 'Profile', path: '/profile', icon: 'profile', available: true },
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

      {name === 'search' && (
        <>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.5 4.5" />
        </>
      )}

      {name === 'handshakes' && (
        <>
          <path d="m8 12 2.2 2.2a2 2 0 0 0 2.8 0l3-3" />
          <path d="m3 9 4-4 4 2-3 3-3 3-2-4Z" />
          <path d="m21 9-4-4-4 2 3 3 3 3 2-4Z" />
          <path d="m7 15 2 2m1-1 2 2m2-2 2 2" />
        </>
      )}

      {name === 'profile' && (
        <>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 21c.7-3.7 3.2-5.5 7-5.5s6.3 1.8 7 5.5" />
        </>
      )}
    </svg>
  )
}

export default function AppLayout() {
  const { profile, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [isMobile, setIsMobile] = useState(() =>
    window.matchMedia('(max-width: 850px)').matches,
  )
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    window.matchMedia('(max-width: 850px)').matches,
  )
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [eventsMenuOpen, setEventsMenuOpen] = useState(false)
  const [unreadNotifications, setUnreadNotifications] = useState(0)

  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const mobileSearchToggleButtonRef = useRef<HTMLButtonElement>(null)
  const primaryNavigationRef = useRef<HTMLDivElement>(null)
  const eventsMenuTriggerRef = useRef<HTMLButtonElement>(null)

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

    const handleViewportChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches)
      setSidebarCollapsed(event.matches)
      setMobileSidebarOpen(false)
      if (!event.matches) setMobileSearchOpen(false)
    }

    mobileQuery.addEventListener('change', handleViewportChange)

    return () => {
      mobileQuery.removeEventListener('change', handleViewportChange)
    }
  }, [])

  useEffect(() => {
    if (!eventsMenuOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !primaryNavigationRef.current?.contains(event.target)
      ) {
        setEventsMenuOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setEventsMenuOpen(false)
      eventsMenuTriggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [eventsMenuOpen])

  const isEventsCategoryRoute =
    location.pathname === '/events' ||
    location.pathname === '/events/' ||
    location.pathname === '/map' ||
    location.pathname === '/discover'
  const selectedNavigationCategory = isEventsCategoryRoute
    ? getEventsCategoryFromSearch(location.search) ?? ''
    : null

  const selectEventsCategory = (category: string) => {
    const nextLocation = getEventsCategoryNavigationLocation(
      location,
      category,
    )
    setEventsMenuOpen(false)
    navigate(nextLocation, {
      state:
        nextLocation.pathname === location.pathname
          ? location.state
          : null,
    })
    eventsMenuTriggerRef.current?.focus()
  }

  useEffect(() => {
    if (!mobileSidebarOpen) return

    const previousBodyOverflow = document.body.style.overflow
    const menuButton = mobileMenuButtonRef.current

    document.body.style.overflow = 'hidden'

    const focusFrame = window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(
          '#byb-main-sidebar .byb-sidebar-toggle',
        )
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
      } else if (
        event.shiftKey &&
        document.activeElement === firstElement
      ) {
        event.preventDefault()
        lastElement.focus()
      } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
      ) {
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
      setUnreadNotifications(0)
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
            console.error(
              'Unable to load notification count:',
              requestError,
            )
          }
        })
    }

    refreshUnreadCount()

    const intervalId = window.setInterval(refreshUnreadCount, 60_000)

    window.addEventListener(
      'byb:notifications-updated',
      refreshUnreadCount,
    )

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener(
        'byb:notifications-updated',
        refreshUnreadCount,
      )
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
        end={item.path === '/home'}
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

  const primaryNavigation = (
    <div
      className={`byb-primary-navigation-shell${isMobile ? ' is-mobile' : ' is-desktop'}`}
      ref={primaryNavigationRef}
    >
      <nav
        className="byb-mobile-category-navigation"
        aria-label="BYB navigation"
      >
        <NavLink
          to="/home"
          end
          className={({ isActive }) =>
            `byb-category-item${isActive ? ' active' : ''}`
          }
        >
          For You
        </NavLink>

        <NavLink
          to="/map"
          end
          className={({ isActive }) =>
            `byb-category-item${isActive ? ' active' : ''}`
          }
        >
          BYB Map
        </NavLink>

        <button
          className={`byb-category-item byb-events-menu-trigger${location.pathname.startsWith('/events') ? ' active' : ''}${eventsMenuOpen ? ' is-open' : ''}`}
          type="button"
          aria-expanded={eventsMenuOpen}
          aria-controls="byb-events-category-menu"
          onClick={() =>
            setEventsMenuOpen((isOpen) => !isOpen)
          }
          ref={eventsMenuTriggerRef}
        >
          Events
          <span className="byb-events-menu-chevron" aria-hidden="true">
            ⌄
          </span>
        </button>

        <NavLink
          to="/clubs"
          className={({ isActive }) =>
            `byb-category-item${isActive ? ' active' : ''}`
          }
        >
          Clubs
        </NavLink>

        <NavLink
          to="/about"
          className={({ isActive }) =>
            `byb-category-item byb-category-secondary${isActive ? ' active' : ''}`
          }
        >
          About
        </NavLink>

        <NavLink
          to="/community-guidelines"
          className={({ isActive }) =>
            `byb-category-item byb-category-secondary${isActive ? ' active' : ''}`
          }
        >
          Community
        </NavLink>

        <NavLink
          to="/terms"
          className={({ isActive }) =>
            `byb-category-item byb-category-secondary${isActive ? ' active' : ''}`
          }
        >
          Legal
        </NavLink>
      </nav>

      {eventsMenuOpen && (
        <div
          className="byb-events-category-menu"
          id="byb-events-category-menu"
          role="group"
          aria-label="Event categories"
        >
          <button
            type="button"
            className={`byb-events-category-option${selectedNavigationCategory === '' ? ' is-active' : ''}`}
            aria-pressed={selectedNavigationCategory === ''}
            onClick={() => selectEventsCategory('')}
          >
            All Events
          </button>
          {EVENT_CATEGORIES.map((category) => (
            <button
              type="button"
              className={`byb-events-category-option${selectedNavigationCategory === category.value ? ' is-active' : ''}`}
              key={category.value}
              aria-pressed={
                selectedNavigationCategory === category.value
              }
              onClick={() =>
                selectEventsCategory(category.value)
              }
            >
              {category.navigationLabel}
            </button>
          ))}
        </div>
      )}
    </div>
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
          className={`byb-create-toolbar${isMobile && mobileSearchOpen ? ' mobile-search-open' : ''}`}
        >
          {isMobile ? (
            <button
              ref={mobileMenuButtonRef}
              type="button"
              className="byb-mobile-menu-button"
              aria-label={
                mobileSidebarOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
              }
              aria-controls="byb-main-sidebar"
              aria-expanded={mobileSidebarOpen}
              title={mobileSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
              onClick={() => {
                setMobileSidebarOpen((previous) => !previous)
              }}
            >
              {mobileSidebarOpen ? '\u00AB' : '\u00BB'}
            </button>
          ) : (
            primaryNavigation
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
            {isMobile ? (
              <button
                ref={mobileSearchToggleButtonRef}
                type="button"
                className="byb-header-search-toggle"
                aria-label={
                  mobileSearchOpen ? 'Close search' : 'Open search'
                }
                aria-controls="byb-global-search-slot"
                aria-expanded={mobileSearchOpen}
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
            ) : (
              <GlobalSearchBox
                key={
                  location.pathname === '/search'
                    ? `search:${searchQuery}`
                    : 'global-search'
                }
                initialQuery={searchQuery}
                onSearch={handleGlobalSearch}
              />
            )}

            <NavLink
              to="/notifications"
              className={({ isActive }) =>
                `byb-header-notifications${isActive ? ' active' : ''}`
              }
              aria-label={`Notifications${displayedUnreadNotifications ? `, ${displayedUnreadNotifications} unread` : ''}`}
              title="Notifications"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" />
                <path d="M10 21h4" />
              </svg>

              {displayedUnreadNotifications > 0 && (
                <span className="byb-notification-badge">
                  {displayedUnreadNotifications > 99
                    ? '99+'
                    : displayedUnreadNotifications}
                </span>
              )}
            </NavLink>
          </div>

          {isMobile && mobileSearchOpen && (
            <div
              id="byb-global-search-slot"
              className="byb-global-search-slot is-mobile-search-open"
            >
              <GlobalSearchBox
                initialQuery={searchQuery}
                onSearch={handleGlobalSearch}
                mobileExpanded
                onMobileClose={closeMobileSearch}
              />
            </div>
          )}
        </header>

        {isMobile && primaryNavigation}

        <Outlet />
      </main>

      <RightSidebar />

      <nav
        className="byb-mobile-navigation"
        aria-label="Mobile navigation"
      >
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
            <span
              className="byb-mobile-create-icon"
              aria-hidden="true"
            >
              +
            </span>
            <span>Create</span>
          </NavLink>
        </div>

        {mobileNavigation.slice(2).map(renderNavigationItem)}
      </nav>
    </div>
  )
}
