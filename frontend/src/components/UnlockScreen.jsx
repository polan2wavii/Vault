import { useEffect, useState } from 'react'
import {
  generateSalt,
  deriveKeyFromPassword,
  createVerifier,
  checkVerifier
} from '../utils/crypto.js'
import { fetchVaultProfile, createVaultProfile } from '../api/vault.js'

export default function UnlockScreen({ onUnlocked }) {
  const [checking, setChecking] = useState(true)
  const [hasProfile, setHasProfile] = useState(false)
  const [profile, setProfile] = useState(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchVaultProfile()
      .then((data) => {
        if (cancelled) return
        setProfile(data)
        setHasProfile(true)
        setLoadError('')
      })
      .catch((err) => {
        if (cancelled) return
        // Only a missing profile means "create a vault". A network or auth
        // failure must not offer to overwrite the encryption parameters.
        if (err.status === 404) {
          setHasProfile(false)
          setLoadError('')
        } else {
          setLoadError(err.message || 'Could not reach the server.')
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const handleSetup = async (e) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const salt = generateSalt()
      const key = await deriveKeyFromPassword(password, salt)
      const verifier = await createVerifier(key)
      await createVaultProfile({ salt, verifier })
      setPassword('')
      setConfirm('')
      onUnlocked(key)
    } catch (err) {
      setError(err.message || 'Something went wrong setting up the vault.')
    } finally {
      setBusy(false)
    }
  }

  const handleUnlock = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const key = await deriveKeyFromPassword(password, profile.salt)
      const ok = await checkVerifier(key, {
        iv: profile.verifier_iv,
        data: profile.verifier_data
      })
      if (!ok) {
        setError('Incorrect master password.')
        setBusy(false)
        return
      }
      setPassword('')
      onUnlocked(key)
    } catch (err) {
      setError('Incorrect master password.')
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return (
      <div className="unlock-wrap">
        <div className="unlock-card">
          <p className="unlock-sub">Loading...</p>
        </div>
      </div>
    )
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

        {loadError ? (
          <>
            <h2>Could not open the vault</h2>
            <p className="unlock-sub">{loadError}</p>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                setChecking(true)
                setLoadError('')
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </button>
          </>
        ) : hasProfile ? (
          <>
            <h2>Unlock your vault</h2>
            <p className="unlock-sub">Enter your master password to decrypt your saved boxes.</p>
            <form onSubmit={handleUnlock}>
              <input
                type="password"
                placeholder="Master password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              {error && <div className="unlock-error">{error}</div>}
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? 'Unlocking...' : 'Unlock'}
              </button>
            </form>
            <p className="unlock-sub" style={{ marginTop: 18, marginBottom: 0 }}>
              There is no password recovery here by design. If the master password is lost, the
              vault entries cannot be decrypted by anyone, including us.
            </p>
          </>
        ) : (
          <>
            <h2>Create your vault</h2>
            <p className="unlock-sub">
              Choose a master password. It encrypts everything you store here and is different
              from your account password. It is never sent to the server. If you lose it, your
              data cannot be recovered.
            </p>
            <form onSubmit={handleSetup}>
              <input
                type="password"
                placeholder="Master password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
              <input
                type="password"
                placeholder="Confirm master password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              {error && <div className="unlock-error">{error}</div>}
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {busy ? 'Setting up...' : 'Create vault'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
