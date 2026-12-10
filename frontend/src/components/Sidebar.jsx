export default function Sidebar({
  entries,
  activeId,
  searchQuery,
  onSearchChange,
  onSelect,
  onNew
}) {
  const q = searchQuery.trim().toLowerCase()
  const filtered = entries
    .filter(
      (e) =>
        !q ||
        (e.app || '').toLowerCase().includes(q) ||
        (e.username || '').toLowerCase().includes(q)
    )
    .sort((a, b) => (a.app || '').localeCompare(b.app || ''))

  return (
    <div className="sidebar">
      <div className="sidebar-tools">
        <div className="search-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="text"
            placeholder="Search boxes..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
        <button className="btn-add" onClick={onNew} aria-label="New box" title="New box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      <ul className="box-list">
        {filtered.length === 0 && (
          <li className="empty-side">
            {entries.length === 0 ? 'No boxes yet' : 'No matches'}
          </li>
        )}
        {filtered.map((e) => (
          <li
            key={e.id}
            className={'box-row' + (e.id === activeId ? ' active' : '')}
            onClick={() => onSelect(e.id)}
          >
            <div className="keyhole">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <circle cx="12" cy="9" r="3" />
                <path d="M12 12v6" />
              </svg>
            </div>
            <div className="meta">
              <div className="name">{e.app || 'Untitled'}</div>
              <div className="sub">{e.username || 'no username set'}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
