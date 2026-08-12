import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, setAccessToken, setRefreshToken, getRefreshToken, onAuthenticationLost } from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('checking') // checking | authed | anon

  const clearSession = useCallback(() => {
    setAccessToken(null)
    setRefreshToken(null)
    setUser(null)
    setStatus('anon')
  }, [])

  useEffect(() => {
    onAuthenticationLost(clearSession)
  }, [clearSession])

  useEffect(() => {
    // On load, try to silently resume a session from the stored refresh
    // token by hitting a protected endpoint - the api client's 401 handler
    // will attempt a refresh automatically.
    const refresh = getRefreshToken()
    if (!refresh) {
      setStatus('anon')
      return
    }
    api
      .get('/auth/me/')
      .then((data) => {
        setUser(data)
        setStatus('authed')
      })
      .catch(() => setStatus('anon'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (username, password) => {
    const tokens = await api.post('/auth/token/', { username, password }, { auth: false })
    setAccessToken(tokens.access)
    setRefreshToken(tokens.refresh)
    const me = await api.get('/auth/me/')
    setUser(me)
    setStatus('authed')
  }

  const register = async (username, email, password) => {
    await api.post('/auth/register/', { username, email, password }, { auth: false })
    await login(username, password)
  }

  const logout = () => {
    clearSession()
  }

  return (
    <AuthContext.Provider value={{ user, status, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
