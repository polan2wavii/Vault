import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  api,
  setAccessToken,
  setRefreshToken,
  getRefreshToken,
  onAuthenticationLost,
  blacklistRefreshToken
} from '../api/client.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('checking') // checking | authed | anon

  const clearSession = useCallback(() => {
    setAccessToken(null)
    setRefreshToken(null)
    queryClient.clear()
    setUser(null)
    setStatus('anon')
  }, [queryClient])

  useEffect(() => {
    onAuthenticationLost(clearSession)
  }, [clearSession])

  useEffect(() => {
    // Resume from the stored refresh token. The access token is memory-only,
    // so a reload always has to rotate the refresh token first.
    const refresh = getRefreshToken()
    if (!refresh) {
      setStatus('anon')
      return undefined
    }
    let cancelled = false
    api
      .get('/auth/me/')
      .then((data) => {
        if (cancelled) return
        setUser(data)
        setStatus('authed')
      })
      .catch(() => {
        if (!cancelled) setStatus('anon')
      })
    return () => {
      cancelled = true
    }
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

  const logout = async () => {
    await blacklistRefreshToken()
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
