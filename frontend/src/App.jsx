import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import Login from './components/Login.jsx'
import Register from './components/Register.jsx'
import UnlockScreen from './components/UnlockScreen.jsx'
import VaultView from './components/VaultView.jsx'

function VaultGate() {
  const queryClient = useQueryClient()
  const [vaultKey, setVaultKey] = useState(null)

  const lock = () => {
    // Decrypted entries live in the React Query cache, which outlives this
    // screen. Drop them when the vault locks.
    queryClient.removeQueries({ queryKey: ['vault-entries'] })
    setVaultKey(null)
  }

  if (!vaultKey) {
    return <UnlockScreen onUnlocked={(key) => setVaultKey(key)} />
  }
  return <VaultView vaultKey={vaultKey} onLock={lock} />
}

function RequireAuth({ children }) {
  const { status } = useAuth()

  if (status === 'checking') {
    return (
      <div className="unlock-wrap">
        <div className="unlock-card">
          <p className="unlock-sub">Loading...</p>
        </div>
      </div>
    )
  }
  if (status === 'anon') return <Navigate to="/login" replace />
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <VaultGate />
          </RequireAuth>
        }
      />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
