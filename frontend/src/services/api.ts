
import axios, {
  type InternalAxiosRequestConfig,
} from 'axios'

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV
    ? 'http://127.0.0.1:8000/api'
    : `${window.location.origin}/api`)

const ACCESS_TOKEN_KEY = 'byb_access_token'
const REFRESH_TOKEN_KEY = 'byb_refresh_token'
const USER_KEY = 'byb_user'

interface RefreshResponse {
  access: string
  refresh?: string
}

export interface RestoredSessionTokens {
  access: string
  refresh: string
}

interface RetryableRequestConfig
  extends InternalAxiosRequestConfig {
  _retry?: boolean
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Only one refresh operation can run at a time.
let refreshPromise: Promise<string> | null = null
let sessionInvalidated = false

function clearSession() {
  const hadSession = Boolean(
    localStorage.getItem(ACCESS_TOKEN_KEY) ||
    localStorage.getItem(REFRESH_TOKEN_KEY) ||
    localStorage.getItem(USER_KEY),
  )

  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_KEY)

  sessionInvalidated = true

  if (hadSession) {
    // Allow provider effects to register before dispatching.
    window.setTimeout(() => {
      if (!localStorage.getItem(ACCESS_TOKEN_KEY)) {
        window.dispatchEvent(
          new Event('byb:auth-expired'),
        )
      }
    }, 0)
  }
}

function tokenIsExpired(
  token: string | null,
): boolean {
  if (!token) return true

  try {
    const payload = token.split('.')[1]

    if (!payload) return true

    const base64 = payload
      .replace(/-/g, '+')
      .replace(/_/g, '/')

    const claims = JSON.parse(
      window.atob(
        base64.padEnd(
          Math.ceil(base64.length / 4) * 4,
          '=',
        ),
      ),
    ) as { exp?: unknown }

    return (
      typeof claims.exp !== 'number' ||
      claims.exp <= Date.now() / 1000 + 15
    )
  } catch {
    return true
  }
}

async function performTokenRefresh(): Promise<string> {
  const currentRefreshToken =
    localStorage.getItem(REFRESH_TOKEN_KEY)

  if (!currentRefreshToken) {
    throw new Error('Refresh token is missing')
  }

  // Use plain axios to avoid triggering this API client's
  // response interceptor recursively.
  const response = await axios.post<RefreshResponse>(
    `${API_BASE_URL.replace(/\/+$/, '')}/accounts/token/refresh/`,
    {
      refresh: currentRefreshToken,
    },
    {
      headers: {
        'Content-Type': 'application/json',
      },
    },
  )

  const newAccessToken = response.data.access

  if (!newAccessToken) {
    throw new Error('Access token was not returned')
  }

  // Save the new access token.
  localStorage.setItem(
    ACCESS_TOKEN_KEY,
    newAccessToken,
  )

  // SimpleJWT may return a rotated refresh token.
  const newRefreshToken =
    response.data.refresh || currentRefreshToken

  localStorage.setItem(
    REFRESH_TOKEN_KEY,
    newRefreshToken,
  )

  // Keep React's authentication context synchronized.
  window.dispatchEvent(
    new CustomEvent('byb:tokens-refreshed', {
      detail: {
        access: newAccessToken,
        refresh: newRefreshToken,
      },
    }),
  )

  return newAccessToken
}

function getRefreshedAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null
    })
  }

  return refreshPromise
}

// Restore a previously authenticated session during app startup.
// This shares the same refresh promise used by normal API requests.
export async function restoreStoredSession(): Promise<RestoredSessionTokens> {
  const refreshToken =
    localStorage.getItem(REFRESH_TOKEN_KEY)

  if (tokenIsExpired(refreshToken)) {
    throw new Error('Refresh token is missing or expired')
  }

  let accessToken =
    localStorage.getItem(ACCESS_TOKEN_KEY)

  if (tokenIsExpired(accessToken)) {
    accessToken = await getRefreshedAccessToken()
  }

  const latestRefreshToken =
    localStorage.getItem(REFRESH_TOKEN_KEY)

  if (
    !accessToken ||
    tokenIsExpired(accessToken) ||
    tokenIsExpired(latestRefreshToken)
  ) {
    throw new Error('Unable to restore authentication session')
  }

  sessionInvalidated = false

  return {
    access: accessToken,
    refresh: latestRefreshToken!,
  }
}

// Refresh expired JWTs before starting protected requests.
api.interceptors.request.use(async (config) => {
  const requestUrl = config.url || ''

  const authEndpoints = [
    '/accounts/token/refresh/',
    '/accounts/login/',
    '/accounts/signup/',
    '/accounts/verify-signup/',
    '/accounts/password-reset/',
  ]

  const isAuthEndpoint = authEndpoints.some(
    (endpoint) => requestUrl.includes(endpoint),
  )

  let accessToken =
    localStorage.getItem(ACCESS_TOKEN_KEY)

  if (!isAuthEndpoint && sessionInvalidated) {
    if (accessToken) {
      sessionInvalidated = false
    } else {
      throw new axios.CanceledError(
        'Please sign in to continue.',
      )
    }
  }

  if (
    !isAuthEndpoint &&
    accessToken &&
    tokenIsExpired(accessToken)
  ) {
    const refreshToken =
      localStorage.getItem(REFRESH_TOKEN_KEY)

    if (tokenIsExpired(refreshToken)) {
      clearSession()

      throw new axios.CanceledError(
        'Your session has expired. Please sign in again.',
      )
    }

    try {
      accessToken = await getRefreshedAccessToken()
    } catch {
      clearSession()

      throw new axios.CanceledError(
        'Your session has expired. Please sign in again.',
      )
    }
  }

  // Synchronize logout's refresh token with the latest token.
  if (
    requestUrl.includes('/accounts/logout/') &&
    config.data &&
    typeof config.data === 'object' &&
    !Array.isArray(config.data)
  ) {
    const latestRefreshToken =
      localStorage.getItem(REFRESH_TOKEN_KEY)

    if (latestRefreshToken) {
      config.data = {
        ...config.data,
        refresh: latestRefreshToken,
      }
    }
  }

  if (accessToken) {
    config.headers.Authorization =
      `Bearer ${accessToken}`
  }

  // Let Axios set the multipart boundary automatically.
  if (
    typeof FormData !== 'undefined' &&
    config.data instanceof FormData
  ) {
    config.headers.delete('Content-Type')
  }

  return config
})

// Automatically refresh expired access tokens after a 401.
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest =
      error.config as RetryableRequestConfig | undefined

    if (
      !originalRequest ||
      error.response?.status !== 401
    ) {
      return Promise.reject(error)
    }

    const requestUrl = originalRequest.url || ''

    const excludedEndpoints = [
      '/accounts/token/refresh/',
      '/accounts/login/',
      '/accounts/signup/',
      '/accounts/verify-signup/',
      '/accounts/password-reset/',
    ]

    if (
      excludedEndpoints.some(
        (endpoint) => requestUrl.includes(endpoint),
      )
    ) {
      return Promise.reject(error)
    }

    // Prevent infinite retry loops.
    if (originalRequest._retry) {
      return Promise.reject(error)
    }

    // Only refresh when the original request had a bearer token.
    const authorization =
      originalRequest.headers.Authorization

    if (!authorization) {
      return Promise.reject(error)
    }

    originalRequest._retry = true

    try {
      const newAccessToken =
        await getRefreshedAccessToken()

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`

      return api(originalRequest)
    } catch (refreshError) {
      clearSession()

      return Promise.reject(refreshError)
    }
  },
)

export default api
