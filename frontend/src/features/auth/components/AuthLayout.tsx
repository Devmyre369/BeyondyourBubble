
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import BackButton from '../../../components/navigation/BackButton'
import { getRouteBackFallback } from '../../../components/navigation/routeBackFallback'
import { useAuth } from '../../../context/AuthContext'
import '../auth.css'

interface AuthLayoutProps {
  children: ReactNode
  eyebrow?: string
  title: string
  subtitle: string
}

export default function AuthLayout({
  children,
  eyebrow = 'BEYOND YOUR BUBBLE',
  title,
  subtitle,
}: AuthLayoutProps) {
  const location = useLocation()
  const { isAuthenticated } = useAuth()

  const isProfileSetup =
    location.pathname.replace(/\/+$/, '') === '/complete-profile'

  const showBackButton = !isProfileSetup

  return (
    <div className="auth-page-shell">
      <main
        className={`auth-layout ${
          isProfileSetup ? 'auth-layout--profile-setup' : ''
        }`}
      >
        <section className="auth-visual">
          <div className="auth-brand">
            <img
              className="brand-mark"
              src="/images/byb-splash-logo.png"
              alt="BYB"
            />
            <span>BYB</span>
          </div>

          <div className="auth-visual-content">
            <span className="auth-visual-eyebrow">
              DISCOVER. CONNECT. EXPERIENCE.
            </span>

            <h1>
              Life happens
              <br />
              <span>beyond</span> your bubble.
            </h1>

            <p>
              Discover experiences, meet people, and become part of
              something happening around you.
            </p>
          </div>

          <div className="auth-visual-footer">
            <span>YOUR WORLD IS BIGGER THAN YOU THINK.</span>
            <span>(C) 2027 BYB</span>
          </div>
        </section>

        <section className="auth-form-section">
          <div className="auth-form-container">
            {showBackButton && (
              <div className="auth-back-slot">
                <BackButton
                  fallbackTo={getRouteBackFallback(
                    location.pathname,
                    location.state,
                    isAuthenticated,
                  )}
                />
              </div>
            )}

            <div className="auth-mobile-brand">
              <img
                className="brand-mark"
                src="/images/byb-splash-logo.png"
                alt="BYB"
              />
              <span>BYB</span>
            </div>

            <div className="auth-heading">
              <span className="auth-eyebrow">{eyebrow}</span>
              <h2>{title}</h2>
              <p>{subtitle}</p>
            </div>

            <div className="auth-form-content">
              {children}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
