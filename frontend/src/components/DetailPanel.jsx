import { useEffect, useState } from 'react'
import { generatePassword } from '../utils/password.js'

const emptyForm = { app: '', username: '', password: '', notes: '' }

export default function DetailPanel({ entry, isNew, onSave, onDelete, onCopy, saving = false }) {
  const [form, setForm] = useState(emptyForm)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    if (entry) {
      setForm({
        app: entry.app || '',
        username: entry.username || '',
        password: entry.password || '',
        notes: entry.notes || ''
      })
    } else if (isNew) {
      setForm(emptyForm)
    }
    setShowPassword(false)
  }, [entry, isNew])

  if (entry?.unreadable) {
    return (
      <div className="panel">
        <div className="empty-panel">
          <div className="t1">Cannot decrypt this box</div>
          <div className="t2">
            The saved ciphertext did not open with this master password. You can delete it.
            The server never had the plaintext, so it cannot be recovered there.
          </div>
          <button className="btn btn-danger" type="button" onClick={() => onDelete(entry.id)} disabled={saving}>
            Delete box
          </button>
        </div>
      </div>
    )
  }

  if (!entry && !isNew) {
    return (
      <div className="panel">
        <div className="empty-panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="4" y="10" width="16" height="10" rx="1.5" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
          </svg>
          <div className="t1">No box selected</div>
          <div className="t2">Choose a box on the left, or start a new one to store a login.</div>
        </div>
      </div>
    )
  }

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const handleSave = () => {
    if (!form.app.trim()) return
    onSave(form)
  }

  return (
    <div className="panel">
      <div className="nameplate">
        <input
          className="app-name"
          placeholder="Name this box (e.g. Instagram)"
          value={form.app}
          onChange={set('app')}
        />
        <div className="updated">
          {entry?.updatedAt
            ? 'Last updated ' + new Date(entry.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
            : 'Not yet saved'}
        </div>
      </div>

      <div className="fields">
        <div className="field">
          <label>Username or email</label>
          <div className="field-row">
            <input placeholder="you@example.com" value={form.username} onChange={set('username')} />
            <button className="icon-btn" title="Copy" aria-label="Copy username" onClick={(ev) => onCopy(form.username, ev.currentTarget)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="12" height="12" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        </div>

        <div className="field">
          <label>
            Password{' '}
            <span
              className="gen-link"
              onClick={() => {
                setForm((f) => ({ ...f, password: generatePassword() }))
                setShowPassword(true)
              }}
            >
              generate
            </span>
          </label>
          <div className="field-row">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter password"
              value={form.password}
              onChange={set('password')}
            />
            <button className="icon-btn" title="Show/hide" aria-label="Show or hide password" onClick={() => setShowPassword((s) => !s)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
            <div className="divider" />
            <button className="icon-btn" title="Copy" aria-label="Copy password" onClick={(ev) => onCopy(form.password, ev.currentTarget)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="9" y="9" width="12" height="12" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </button>
          </div>
        </div>

        <div className="field">
          <label>Notes</label>
          <textarea
            className="notes"
            placeholder="Recovery codes, security questions, anything else worth remembering..."
            value={form.notes}
            onChange={set('notes')}
          />
        </div>
      </div>

      <div className="actions">
        <div>
          {entry && (
            <button className="btn btn-danger" type="button" onClick={() => onDelete(entry.id)} disabled={saving}>
              Delete box
            </button>
          )}
        </div>
        <button className="btn btn-primary" type="button" onClick={handleSave} disabled={saving || !form.app.trim()}>
          {saving ? 'Saving...' : entry ? 'Save changes' : 'Add box'}
        </button>
      </div>
    </div>
  )
}
