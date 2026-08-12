export default function Header({ count, username, onLock, onLogout }) {
  return (
    <div className="header">
      <div className="brand">
        <div className="brand-mark">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: 'var(--brass)' }}>
            <rect x="4" y="10" width="16" height="10" rx="1.5" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
            <circle cx="12" cy="14.5" r="1.6" fill="currentColor" stroke="none" />
            <path d="M12 16.1V17.5" />
          </svg>
        </div>
        <div>
          <h1>Vault</h1>
          <p>{count} {count === 1 ? 'box' : 'boxes'} stored{username ? ` · ${username}` : ''}</p>
        </div>
      </div>
      <div className="header-right">
        <div className="lock-status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M20 6 9 17l-5-5" />
          </svg>
          Encrypted
        </div>
        <button className="btn" onClick={onLock}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14, verticalAlign: -2, marginRight: 6 }}>
            <rect x="4" y="10" width="16" height="10" rx="1.5" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
          </svg>
          Lock vault
        </button>
        <button className="btn" onClick={onLogout}>Sign out</button>
      </div>
    </div>
  )
}
