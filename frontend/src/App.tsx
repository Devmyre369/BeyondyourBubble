
import { useEffect, useRef, useState } from 'react'
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'

import WelcomePage from './features/auth/pages/WelcomePage'
import LoginPage from './features/auth/pages/LoginPage'
import SignupPage from './features/auth/pages/SignupPage'
import VerifySignupPage from './features/auth/pages/VerifySignupPage'
import ForgotPasswordPage from './features/auth/pages/ForgotPasswordPage'
import ResetPasswordPage from './features/auth/pages/ResetPasswordPage'
import AboutPage from './features/information/pages/AboutPage'
import {
  CommunityGuidelinesPage,
  SafetyPage,
  HelpPage,
  TermsPage,
  PrivacyPage,
  CookiesPage,
  ContactPage,
} from './features/information/pages/InformationPages'

import ProtectedRoute from './features/auth/components/ProtectedRoute'
import ProfileRoute from './features/profile/components/ProfileRoute'

import ProfileSetupPage from './features/profile/pages/ProfileSetupPage'
import ProfilePage from './features/profile/pages/ProfilePage'
import ProfileEditPage from './features/profile/pages/ProfileEditPage'
import SettingsPage from './features/settings/SettingsPage'

import FeedPage from './features/feed/FeedPage'
import SavedPage from './features/feed/SavedPage'
import CreatePostPage from './features/feed/CreatePostPage'
import DeletePostPage from './features/vibespace/pages/DeletePostPage'

import EventsPage from './features/events/EventsPage'
import MyEventsPage from './features/events/MyEventsPage'
import EventCreatePage from './features/events/EventCreatePage'
import EventDetailPage from './features/events/EventDetailPage'
import IndividualEventManagementPage from './features/events/IndividualEventManagementPage'
import EventModerationPage from './features/events/EventModerationPage'
import DiscoverPage from './features/discover/DiscoverPage'

import HubDiscoverPage from './features/hubs/HubDiscoverPage'
import HubDetailPage from './features/hubs/HubDetailPage'
import HubSettingsPage from './features/hubs/HubSettingsPage'
import HubReviewPage from './features/hubs/HubReviewPage'

import SearchPage from './features/search/SearchPage'
import PublicUserProfilePage from './features/search/PublicUserProfilePage'
import NotificationsPage from './features/notifications/NotificationsPage'
import HandshakesPage from './features/handshakes/HandshakesPage'

import PublicPageLayout from './components/layout/PublicPageLayout'
import AppLayout from './components/layout/AppLayout'
import {
  DISCOVER_ROUTE,
  LEGACY_MAP_ROUTE,
  MAP_ROUTE,
} from './components/layout/navigationRoutes'
import BackButton from './components/navigation/BackButton'
import { getRouteBackFallback } from './components/navigation/routeBackFallback'
import SplashScreen from './components/SplashScreen'

import { useAuth } from './context/AuthContext'
import { FollowProvider } from './context/FollowProvider'

import './features/profile/components/profile-experience.css'

// Prevent authenticated users from accessing login/signup/welcome pages.
function PublicOnlyRoute() {
  const { isAuthenticated, authReady } = useAuth()

  if (!authReady) {
    return null
  }

  if (isAuthenticated) {
    return <Navigate to="/home" replace />
  }

  return <Outlet />
}

// Handle public user profiles.
function PublicProfileLayout() {
  const { isAuthenticated, authReady } = useAuth()
  const location = useLocation()

  if (!authReady) {
    return null
  }

  if (isAuthenticated) return <AppLayout />

  return (
    <div className="public-profile-layout">
      <div className="public-profile-route-back">
        <BackButton
          fallbackTo={getRouteBackFallback(
            location.pathname,
            location.state,
            false,
          )}
        />
      </div>
      <Outlet />
    </div>
  )
}

// Use the appropriate layout for informational pages.
function InformationPageLayout() {
  const { isAuthenticated, authReady } = useAuth()

  if (!authReady) {
    return null
  }

  return isAuthenticated ? <AppLayout /> : <PublicPageLayout />
}

// Preserve query params, hash, and state when redirecting legacy Hub routes.
function LegacyHubRedirect({ to }: { to?: string }) {
  const location = useLocation()
  const pathname =
    to ?? location.pathname.replace(/^\/hubs(?=\/|$)/, '/clubs')

  return (
    <Navigate
      to={{
        pathname,
        search: location.search,
        hash: location.hash,
      }}
      state={location.state}
      replace
    />
  )
}

export default function App() {
  const { isAuthenticated, authReady } = useAuth()

  const [showSplash, setShowSplash] = useState(true)

  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const previousAuthState = useRef(false)
  const initialAuthCheckComplete = useRef(false)

  // Initial app launch: show splash for at least 1.6 seconds.
  useEffect(() => {
    splashTimer.current = setTimeout(() => {
      setShowSplash(false)
      splashTimer.current = null
    }, 1600)

    return () => {
      if (splashTimer.current) {
        clearTimeout(splashTimer.current)
        splashTimer.current = null
      }
    }
  }, [])

  // Handle successful login/signup without treating session restoration as login.
  useEffect(() => {
    if (!authReady) {
      return
    }

    // Record the initial restored authentication state.
    // Do not trigger the post-login splash during application startup.
    if (!initialAuthCheckComplete.current) {
      previousAuthState.current = isAuthenticated
      initialAuthCheckComplete.current = true
      return
    }

    const wasAuthenticated = previousAuthState.current

    previousAuthState.current = isAuthenticated

    if (!wasAuthenticated && isAuthenticated) {
      if (splashTimer.current) {
        clearTimeout(splashTimer.current)
      }

      setShowSplash(true)

      splashTimer.current = setTimeout(() => {
        setShowSplash(false)
        splashTimer.current = null
      }, 3000)
    }
  }, [authReady, isAuthenticated])

  return (
    <>
      <FollowProvider>
        <Routes>
          {/* Public-only authentication routes */}
          <Route element={<PublicOnlyRoute />}>
            <Route path="/" element={<WelcomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            <Route
              path="/verify-signup"
              element={<VerifySignupPage />}
            />
          </Route>

          {/* Password recovery routes */}
          <Route
            path="/forgot-password"
            element={<ForgotPasswordPage />}
          />

          <Route
            path="/reset-password"
            element={<ResetPasswordPage />}
          />

          {/* Informational pages: public layout or authenticated BYB layout */}
          <Route element={<InformationPageLayout />}>
            <Route path="/about" element={<AboutPage />} />
            <Route
              path="/community-guidelines"
              element={<CommunityGuidelinesPage />}
            />
            <Route path="/safety" element={<SafetyPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/cookies" element={<CookiesPage />} />
          </Route>

          {/* Public user profiles */}
          <Route element={<PublicProfileLayout />}>
            <Route
              path="/users/:username/events/:category?"
              element={<PublicUserProfilePage isEventsRoute />}
            />
            <Route
              path="/users/:username/clubs/:category?"
              element={<PublicUserProfilePage isClubsRoute />}
            />
            <Route
              path="/users/:username/:section?"
              element={<PublicUserProfilePage />}
            />
          </Route>

          {/* Authenticated application routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route
                path="/complete-profile"
                element={<ProfileSetupPage />}
              />

              <Route
                path="/settings"
                element={<SettingsPage />}
              />

              {/* Feed is accessible without completing a profile. */}
              <Route path="/home" element={<FeedPage />} />

              <Route
                path="/clubs/:clubId/events/create"
                element={<EventCreatePage />}
              />

              <Route path="/clubs" element={<HubDiscoverPage />} />

              {/* Dedicated Club Settings */}
              <Route
                path="/clubs/:clubId/settings"
                element={<HubSettingsPage />}
              />

              <Route
                path="/clubs/:clubId"
                element={<HubDetailPage />}
              />

              {/* Legacy Hub routes redirected to canonical Club routes */}
              <Route
                path="/hubs/apply"
                element={<LegacyHubRedirect to="/clubs" />}
              />

              <Route
                path="/hubs/applications"
                element={<LegacyHubRedirect to="/clubs" />}
              />

              <Route
                path="/hubs/:hubId/events/create"
                element={<LegacyHubRedirect />}
              />

              <Route
                path="/hubs"
                element={<LegacyHubRedirect to="/clubs" />}
              />

              <Route
                path="/hubs/:hubId"
                element={<LegacyHubRedirect />}
              />

              {/* These routes still require an existing profile. */}
              <Route element={<ProfileRoute />}>
                <Route path="/saved" element={<SavedPage />} />

                <Route
                  path={LEGACY_MAP_ROUTE}
                  element={<DiscoverPage />}
                />
                <Route path={MAP_ROUTE} element={<DiscoverPage />} />
                <Route
                  path={DISCOVER_ROUTE}
                  element={<SearchPage />}
                />

                <Route
                  path="/create"
                  element={<CreatePostPage key="vibe-default" />}
                />

                <Route
                  path="/create/vibe"
                  element={<CreatePostPage key="vibe" initialType="vibe" />}
                />

                <Route
                  path="/create/moment"
                  element={<CreatePostPage key="moment" initialType="moment" />}
                />

                <Route
                  path="/delete/:contentType/:id"
                  element={<DeletePostPage />}
                />

                {/* Personal event collection */}
                <Route
                  path="/my/events"
                  element={<MyEventsPage />}
                />

                {/* Public event discovery */}
                <Route path="/events" element={<EventsPage />} />

                <Route path="/events/create" element={<EventCreatePage />} />

                <Route
                  path="/events/manage"
                  element={<IndividualEventManagementPage />}
                />

                <Route
                  path="/events/:eventId"
                  element={<EventDetailPage />}
                />

                <Route
                  path="/staff/events/moderation"
                  element={<EventModerationPage />}
                />

                <Route
                  path="/staff/hubs/review"
                  element={<HubReviewPage />}
                />

                <Route
                  path="/notifications"
                  element={<NotificationsPage />}
                />

                <Route
                  path="/handshakes"
                  element={<HandshakesPage />}
                />

                <Route path="/search" element={<SearchPage />} />

                <Route
                  path="/profile/events/:category?"
                  element={<ProfilePage isEventsRoute />}
                />

                <Route
                  path="/profile/clubs/:category?"
                  element={<ProfilePage isClubsRoute />}
                />

                <Route
                  path="/profile/:section?"
                  element={<ProfilePage />}
                />

                <Route
                  path="/edit-profile"
                  element={<ProfileEditPage />}
                />
              </Route>
            </Route>
          </Route>

          {/* Unknown routes */}
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>
      </FollowProvider>

      {/* Keep splash visible until both conditions are satisfied:
          minimum splash duration completed AND authentication restored. */}
      {(showSplash || !authReady) && <SplashScreen />}
    </>
  )
}
