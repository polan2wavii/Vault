// Thin fetch wrapper around the Django REST API.
//
// The access token lives in memory only, so it disappears on reload and is
// not sitting in localStorage for an XSS payload to read. The refresh token
// is in localStorage so a session can resume; logout blacklists it. A
// production deployment would issue that refresh token as an httpOnly,
// Secure, SameSite=Strict cookie instead.
//
// Refresh tokens rotate, and the server blacklists the one it just accepted.
// This client has to store the replacement or the next refresh fails closed
// and the session dies.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
const REFRESH_KEY = 'vault:refresh_token'

let accessToken = null
let onAuthLost = () => {}
let refreshInFlight = null

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export function setAccessToken(token) {
  accessToken = token
}

export function setRefreshToken(token) {
  if (token) localStorage.setItem(REFRESH_KEY, token)
  else localStorage.removeItem(REFRESH_KEY)
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY)
}

export function onAuthenticationLost(handler) {
  onAuthLost = handler
}

async function performRefresh() {
  const refresh = getRefreshToken()
  if (!refresh) return false

  let res
  try {
    res = await fetch(`${API_URL}/auth/token/refresh/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ refresh })
    })
  } catch {
    return false
  }

  if (!res.ok) {
    // 401/400 means this refresh token is expired, rotated, or blacklisted.
    // A 5xx should keep it so a later retry can still succeed.
    if (res.status === 401 || res.status === 400) setRefreshToken(null)
    return false
  }

  const data = await res.json()
  if (!data.access) return false
  setAccessToken(data.access)
  if (data.refresh) setRefreshToken(data.refresh)
  return true
}

function refreshAccessToken() {
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null
    })
  }
  return refreshInFlight
}

export async function blacklistRefreshToken() {
  const refresh = getRefreshToken()
  if (!refresh) return
  try {
    await fetch(`${API_URL}/auth/token/blacklist/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ refresh })
    })
  } catch {
    // Local logout still proceeds when the server is unreachable.
  }
}

function sessionFailure() {
  if (!getRefreshToken()) {
    setAccessToken(null)
    onAuthLost()
    throw new ApiError('Session expired', 401)
  }
  throw new ApiError('Could not reach the server.', 0)
}

async function request(path, { method = 'GET', body, auth = true, retry = true } = {}) {
  if (auth && !accessToken) {
    const refreshed = await refreshAccessToken()
    if (!refreshed) sessionFailure()
  }

  const headers = { 'Content-Type': 'application/json' }
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      credentials: 'omit',
      body: body !== undefined ? JSON.stringify(body) : undefined
    })
  } catch {
    throw new ApiError('Could not reach the server.', 0)
  }

  if (res.status === 401 && auth && retry) {
    setAccessToken(null)
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      return request(path, { method, body, auth, retry: false })
    }
    sessionFailure()
  }

  if (!res.ok) {
    let detail
    try {
      const errBody = await res.json()
      detail = errBody.detail || JSON.stringify(errBody)
    } catch {
      detail = res.statusText
    }
    throw new ApiError(detail || `Request failed (${res.status})`, res.status)
  }

  if (res.status === 204) return null
  return res.json()
}

export const api = {
  get: (path, opts) => request(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => request(path, { ...opts, method: 'POST', body }),
  put: (path, body, opts) => request(path, { ...opts, method: 'PUT', body }),
  delete: (path, opts) => request(path, { ...opts, method: 'DELETE' })
}
