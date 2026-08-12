import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Header from './Header.jsx'
import Sidebar from './Sidebar.jsx'
import DetailPanel from './DetailPanel.jsx'
import Toast from './Toast.jsx'
import { fetchEntries, createEntry, updateEntry, deleteEntry } from '../api/vault.js'
import { encryptEntry, decryptEntry } from '../utils/crypto.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function VaultView({ vaultKey, onLock }) {
  const { user, logout } = useAuth()
  const queryClient = useQueryClient()
  const [activeId, setActiveId] = useState(null)
  const [isNew, setIsNew] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState({ message: '', visible: false })

  const showToast = (message) => {
    setToast({ message, visible: true })
    setTimeout(() => setToast((t) => ({ ...t, visible: false })), 1600)
  }

  // Each row from the API is opaque ciphertext ({iv, data}); we decrypt it
  // client-side right after fetching, using the key derived at unlock time.
  const entriesQuery = useQuery({
    queryKey: ['vault-entries'],
    queryFn: async () => {
      const rows = await fetchEntries()
      return Promise.all(
        rows.map(async (row) => {
          const fields = await decryptEntry(vaultKey, { iv: row.iv, data: row.data })
          return { id: row.id, ...fields, updatedAt: row.updated_at }
        })
      )
    }
  })

  const entries = entriesQuery.data || []

  const createMutation = useMutation({
    mutationFn: async (fields) => {
      const blob = await encryptEntry(vaultKey, fields)
      const row = await createEntry(blob)
      return { row, fields }
    },
    onSuccess: ({ row, fields }) => {
      queryClient.setQueryData(['vault-entries'], (old = []) => [
        ...old,
        { id: row.id, ...fields, updatedAt: row.updated_at }
      ])
      setActiveId(row.id)
      setIsNew(false)
      showToast('Box saved')
    },
    onError: () => showToast('Could not save — try again')
  })

  const updateMutationFn = useMutation({
    mutationFn: async ({ id, fields }) => {
      const blob = await encryptEntry(vaultKey, fields)
      const row = await updateEntry(id, blob)
      return { row, id, fields }
    },
    onSuccess: ({ row, id, fields }) => {
      queryClient.setQueryData(['vault-entries'], (old = []) =>
        old.map((e) => (e.id === id ? { id, ...fields, updatedAt: row.updated_at } : e))
      )
      showToast('Box saved')
    },
    onError: () => showToast('Could not save — try again')
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => deleteEntry(id),
    onSuccess: (_data, id) => {
      queryClient.setQueryData(['vault-entries'], (old = []) => old.filter((e) => e.id !== id))
      setActiveId(null)
      showToast('Box deleted')
    },
    onError: () => showToast('Could not delete — try again')
  })

  const handleSelect = (id) => {
    setIsNew(false)
    setActiveId(id)
  }

  const handleNew = () => {
    setIsNew(true)
    setActiveId(null)
  }

  const handleSave = (form) => {
    if (isNew) {
      createMutation.mutate(form)
    } else {
      updateMutationFn.mutate({ id: activeId, fields: form })
    }
  }

  const handleDelete = (id) => {
    deleteMutation.mutate(id)
  }

  const handleCopy = (text, btn) => {
    if (!text) return
    navigator.clipboard
      .writeText(text)
      .then(() => {
        showToast('Copied to clipboard')
        if (btn) {
          btn.classList.add('copied')
          setTimeout(() => btn.classList.remove('copied'), 900)
        }
      })
      .catch(() => showToast('Could not copy'))
  }

  const activeEntry = entries.find((e) => e.id === activeId) || null

  return (
    <div className="app">
      <Header count={entries.length} username={user?.username} onLock={onLock} onLogout={logout} />

      <div className="layout">
        <Sidebar
          entries={entries}
          activeId={activeId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={handleSelect}
          onNew={handleNew}
        />
        <DetailPanel
          entry={activeEntry}
          isNew={isNew}
          onSave={handleSave}
          onDelete={handleDelete}
          onCopy={handleCopy}
        />
      </div>

      <p className="disclaimer">
        Entries are encrypted with AES-256-GCM using a key derived from your master password.
        The password is never sent to the server — losing it means losing access to this data.
      </p>

      <Toast message={toast.message} visible={toast.visible} />
    </div>
  )
}
