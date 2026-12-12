// The search and topic filter above a list of guides or pathways, the "12 of 64" line, and the button that shows
// the rest. Long lists stay short: only the first few show until you search or ask for all.
import { C, s } from '../ncd/ui'

export const LIST_LIMIT = 12

export default function ListSearch({ noun, query, onQuery, topics = [], topic, onTopic, shown, total }) {
  return (
    <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
      <div style={{ position: 'relative' }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.sub} strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}>
          <circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" />
        </svg>
        <input type="text" role="searchbox" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={`Search ${noun}: disease, drug, sign…`} aria-label={`Search ${noun}`}
          style={{ ...s.input, paddingLeft: 32, paddingRight: query ? 34 : undefined, marginBottom: 0 }} />
        {query && <button type="button" aria-label="Clear search" onClick={() => onQuery('')}
          style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', border: 0, background: 'transparent', cursor: 'pointer', color: C.sub, fontSize: 18, lineHeight: 1, padding: 4 }}>×</button>}
      </div>
      {topics.length > 1 && (
        <select value={topic} onChange={(e) => onTopic(e.target.value)} aria-label={`Filter ${noun} by topic`} style={{ ...s.input, marginBottom: 0 }}>
          <option value="">All topics ({topics.length})</option>
          {topics.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      )}
      <div style={{ fontSize: 12, color: C.sub }} aria-live="polite">
        {query.trim() || topic
          ? (total ? `${total} ${total === 1 ? noun.replace(/s$/, '') : noun} found` : `No ${noun} match. Try another word.`)
          : `${shown} of ${total} ${noun}`}
      </div>
    </div>
  )
}

export function ShowAll({ hidden, onShow, noun }) {
  if (hidden <= 0) return null
  return (
    <button type="button" onClick={onShow} style={{ ...s.btn, ...s.ghost, width: '100%', marginTop: 6 }}>
      Show {hidden} more {noun}
    </button>
  )
}
