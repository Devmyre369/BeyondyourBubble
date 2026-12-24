import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '../../context/AuthContext'
import SiteFooter from './SiteFooter'

import './PublicPageLayout.css'

export default function PublicPageLayout() {
  const { isAuthenticated, authReady } = useAuth()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  return (
    <div className="public-page-layout">
      <header className="public-page-header">
        <div className="public-header-inner">
          <Link
            to="/"
            className="public-header-brand"
            aria-label="BYB home"
          >
            <span className="public-header-wordmark">BYB</span>
            <span className="public-header-brand-name">
              Beyond Your Bubble
            </span>
          </Link>

          <button
            type="button"
            className="public-mobile-menu-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="public-header-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>

          <nav
            id="public-header-navigation"
            className={`public-header-navigation${mobileMenuOpen ? ' is-open' : ''}`}
            aria-label="Main navigation"
          >
            <div className="public-header-links">
              <NavLink to="/about">About</NavLink>
              <NavLink to="/events">Events</NavLink>
              <NavLink to="/clubs">Clubs</NavLink>
              <NavLink to="/community-guidelines">
                Community
              </NavLink>
              <NavLink to="/help">Help</NavLink>
            </div>

            {authReady && (
              <div className="public-header-actions">
                {isAuthenticated ? (
                  <Link to="/home" className="public-header-primary">
                    Open BYB
                  </Link>
                ) : (
                  <>
                    <Link to="/login" className="public-header-login">
                      Log in
                    </Link>
                    <Link to="/signup" className="public-header-primary">
                      Join BYB
                    </Link>
                  </>
                )}
              </div>
            )}
          </nav>
        </div>
      </header>

      <main className="public-page-main">
        <Outlet />
      </main>

      <div className="public-page-footer">
        <SiteFooter />
      </div>
    </div>
  )
}
