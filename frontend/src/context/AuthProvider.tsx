
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import authApi, {
  type AuthUser,
  type AuthResponse,
} from '../services/authApi'

import {
  restoreStoredSession,
} from '../services/api'

import type { UserProfile } from '../services/profileApi'
import { AuthContext } from './AuthContext'

const ACCESS_TOKEN_KEY = 'byb_access_token'
const REFRESH_TOKEN_KEY = 'byb_refresh_token'
const USER_KEY = 'byb_user'

interface RefreshedTokenDetail {
  access: string
  refresh: string
}

function getStoredUser(): AuthUser | null {
  try {
    const storedUser = localStorage.getItem(USER_KEY)

    if (!storedUser) return null

    const user = JSON.parse(storedUser) as AuthUser

    if (
      !user ||
      typeof user.id !== 'string' ||
      typeof user.username !== 'string' ||
      typeof user.email !== 'string'
    ) {
      return null
    }

    return user
  } catch {
    return null
  }
}

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({
  children,
}: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(null)

  const [profile, setProfileState] =
    useState<UserProfile | null>(null)

  const [profileLoaded, setProfileLoaded] =
    useState(false)

  const [authReady, setAuthReady] = useState(false)

  const [accessToken, setAccessToken] =
    useState<string | null>(null)

  const [refreshToken, setRefreshToken] =
    useState<string | null>(null)

  const completeAuthentication = useCallback(
    (data: AuthResponse) => {
      localStorage.setItem(
        ACCESS_TOKEN_KEY,
        data.tokens.access,
      )

      localStorage.setItem(
        REFRESH_TOKEN_KEY,
        data.tokens.refresh,
      )

      localStorage.setItem(
        USER_KEY,
        JSON.stringify(data.user),
      )

      setAccessToken(data.tokens.access)
      setRefreshToken(data.tokens.refresh)
      setUser(data.user)

      setProfileState(null)
      setProfileLoaded(false)
      setAuthReady(true)
    },
    [],
  )

  const setProfile = useCallback(
    (newProfile: UserProfile | null) => {
      setProfileState(newProfile)
      setProfileLoaded(true)
    },
    [],
  )

  const logout = useCallback(
    async (): Promise<void> => {
      const currentRefreshToken =
        localStorage.getItem(REFRESH_TOKEN_KEY)

      try {
        if (currentRefreshToken) {
          await authApi.logout(currentRefreshToken)
        }
      } catch (error) {
        console.error(
          'Server-side logout failed:',
          error,
        )
      } finally {
        localStorage.removeItem(ACCESS_TOKEN_KEY)
        localStorage.removeItem(REFRESH_TOKEN_KEY)
        localStorage.removeItem(USER_KEY)

        setAccessToken(null)
        setRefreshToken(null)
        setUser(null)

        setProfileState(null)
        setProfileLoaded(false)
        setAuthReady(true)
      }
    },
    [],
  )

  // Restore the existing authentication session on application startup.
  useEffect(() => {
    let cancelled = false

    const restoreSession = async () => {
      const storedAccessToken =
        localStorage.getItem(ACCESS_TOKEN_KEY)

      const storedRefreshToken =
        localStorage.getItem(REFRESH_TOKEN_KEY)

      const storedUser = getStoredUser()

      // No complete stored session exists.
      if (
        !storedAccessToken ||
        !storedRefreshToken ||
        !storedUser
      ) {
        localStorage.removeItem(ACCESS_TOKEN_KEY)
        localStorage.removeItem(REFRESH_TOKEN_KEY)
        localStorage.removeItem(USER_KEY)

        if (!cancelled) {
          setAccessToken(null)
          setRefreshToken(null)
          setUser(null)
          setAuthReady(true)
        }

        return
      }

      try {
        // Retain the existing session or refresh its access token.
        const tokens = await restoreStoredSession()

        if (cancelled) return

        localStorage.setItem(
          USER_KEY,
          JSON.stringify(storedUser),
        )

        setAccessToken(tokens.access)
        setRefreshToken(tokens.refresh)
        setUser(storedUser)
        setAuthReady(true)
      } catch (error) {
        console.warn(
          'Unable to restore authentication session:',
          error,
        )

        localStorage.removeItem(ACCESS_TOKEN_KEY)
        localStorage.removeItem(REFRESH_TOKEN_KEY)
        localStorage.removeItem(USER_KEY)

        if (!cancelled) {
          setAccessToken(null)
          setRefreshToken(null)
          setUser(null)
          setProfileState(null)
          setProfileLoaded(false)
          setAuthReady(true)
        }
      }
    }

    void restoreSession()

    return () => {
      cancelled = true
    }
  }, [])

  // Keep authentication state synchronized with API events.
  useEffect(() => {
    const handleAuthExpired = () => {
      void logout()
    }

    const handleTokensRefreshed = (event: Event) => {
      const customEvent =
        event as CustomEvent<RefreshedTokenDetail>

      const tokens = customEvent.detail

      if (!tokens) return

      setAccessToken(tokens.access)
      setRefreshToken(tokens.refresh)
    }

    window.addEventListener(
      'byb:auth-expired',
      handleAuthExpired,
    )

    window.addEventListener(
      'byb:tokens-refreshed',
      handleTokensRefreshed,
    )

    return () => {
      window.removeEventListener(
        'byb:auth-expired',
        handleAuthExpired,
      )

      window.removeEventListener(
        'byb:tokens-refreshed',
        handleTokensRefreshed,
      )
    }
  }, [logout])

  const value = useMemo(
    () => ({
      user,
      profile,
      accessToken,
      refreshToken,
      isAuthenticated: Boolean(user && accessToken),
      authReady,
      profileLoaded,
      completeAuthentication,
      setProfile,
      logout,
    }),
    [
      user,
      profile,
      accessToken,
      refreshToken,
      authReady,
      profileLoaded,
      completeAuthentication,
      setProfile,
      logout,
    ],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
