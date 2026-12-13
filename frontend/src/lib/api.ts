import axios from 'axios'

/**
 * API origin for deployments where the frontend and backend are on different
 * hosts (for example Vercel + Render). Leave VITE_API_URL unset for local
 * development or same-origin reverse-proxy deployments, and requests continue
 * to use the relative /api/v1 prefix.
 *
 * Accepts either "https://api.example.com" or "https://api.example.com/api/v1".
 */
const configuredApiUrl = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
const apiOrigin = configuredApiUrl.replace(/\/api\/v1$/, '')

export const API_BASE_URL = apiOrigin ? `${apiOrigin}/api/v1` : '/api/v1'

// Do not set a global Content-Type here. Axios adds application/json for plain
// objects automatically, and leaving it unset lets the browser build the
// multipart boundary for FormData (voice transcript corrections, uploads).
export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Endpoints that may legitimately return 401 while the visitor is anonymous.
// They must never trigger the "session expired" redirect.
const AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/developer/login',
  '/auth/developer/register',
  '/auth/developer/me',
  '/auth/me',
  '/auth/refresh',
]

// Routes that require a session. Only these redirect to /login when a session
// expires; anonymous visitors must be able to browse public pages freely.
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/admin',
  '/developer',
  '/new-brief',
  '/brief-review',
  '/client-questions',
  '/checklist',
  '/developer-estimate',
  '/consultation',
  '/voice-brief',
  '/estimator',
  '/feedback',
  '/chat',
  '/maintenance',
  '/settings',
]

function isAuthEndpoint(url: string | undefined): boolean {
  if (!url) return false
  return AUTH_ENDPOINTS.some((endpoint) => url.includes(endpoint))
}

function isProtectedPage(): boolean {
  const path = window.location.pathname
  return PROTECTED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // A failed login/registration/me probe is an ordinary 401, not an
    // expired session. Let the caller handle it.
    if (isAuthEndpoint(originalRequest?.url)) {
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true

      try {
        // Try to refresh token
        const refreshToken = localStorage.getItem('refresh_token')
        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, { refresh_token: refreshToken })
          const { access_token, refresh_token: rotatedRefreshToken } = response.data

          localStorage.setItem('access_token', access_token)
          if (rotatedRefreshToken) localStorage.setItem('refresh_token', rotatedRefreshToken)
          api.defaults.headers.common['Authorization'] = `Bearer ${access_token}`

          return api(originalRequest)
        }
      } catch {
        // Refresh failed, logout
      }

      localStorage.removeItem('access_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('briefready_account_type')
      delete api.defaults.headers.common['Authorization']

      // Only force a login redirect from a page that actually needs a session.
      if (isProtectedPage() && window.location.pathname !== '/login') {
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  }
)

export default api