import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(username, password)
      navigate('/')
    } catch (err) {
      if (err.status === 400 || err.status === 401) {
        setError('Incorrect username or password.')
      } else if (err.status === 429) {
        setError('Too many attempts. Wait a minute and try again.')
      } else {
        setError(err.message || 'Could not sign in.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="unlock-wrap">
      <div className="unlock-card">
        <div className="unlock-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="4" y="10" width="16" height="10" rx="1.5" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
            <circle cx="12" cy="14.5" r="1.6" fill="currentColor" stroke="none" />
            <path d="M12 16.1V17.5" />
          </svg>
        </div>
        <h2>Sign in</h2>
        <p className="unlock-sub">Sign in to your account to reach your vault.</p>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <div className="unlock-error">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="unlock-reset-link">
          <Link to="/register">Need an account? Create one</Link>
        </p>
      </div>
    </div>
  )
}
