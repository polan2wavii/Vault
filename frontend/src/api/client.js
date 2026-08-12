// Thin fetch wrapper around the Django REST API.
//
// The access token is kept in memory only (see AuthContext) - never in
// localStorage - so it can't be lifted by an XSS payload reading storage.
// The refresh token is kept in localStorage as a pragmatic trade-off for a
// portfolio project; a production deployment would issue it as an
// httpOnly, Secure, SameSite=Strict cookie instead so client-side JS can
// never read it at all.

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'
const REFRESH_KEY = 'vault:refresh_token'

let accessToken = null
let onAuthLost = () => {}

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

async function refreshAccessToken() {
  const refresh = getRefreshToken()
  if (!refresh) return false
  const res = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh })
  })
  if (!res.ok) return false
  const data = await res.json()
  setAccessToken(data.access)
  return true
}

async function request(path, { method = 'GET', body, auth = true, retry = true } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })

  if (res.status === 401 && auth && retry) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      return request(path, { method, body, auth, retry: false })
    }
    setAccessToken(null)
    setRefreshToken(null)
    onAuthLost()
    throw new Error('Session expired')
  }

  if (!res.ok) {
    let detail
    try {
      const errBody = await res.json()
      detail = errBody.detail || JSON.stringify(errBody)
    } catch {
      detail = res.statusText
    }
    throw new Error(detail || `Request failed (${res.status})`)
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
