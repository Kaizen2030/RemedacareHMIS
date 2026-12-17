// Search box for a job title from the hospital workforce catalogue (src/data/hospitalWorkforce.js).
// Type a few letters ("nurse", "radio", "pharm", "cook"); pick one and its cadre and suggested access role come with it.
// A title that is not in the list can still be typed and kept.
import { useId, useMemo, useState } from 'react'
import { jobTitleInfo, searchJobTitles } from '../data/hospitalWorkforce'

export default function JobTitlePicker({ value, onChange, inputStyle, placeholder = 'Type: nurse, radiographer, intern…', id, prefer = [] }) {
  const auto = useId()
  const inputId = id || `jt-${auto}`
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const preferKey = prefer.join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => searchJobTitles(jobTitleInfo(value) ? '' : value, 200, prefer), [value, preferKey])
  const pick = (j) => { onChange(j.title, j); setOpen(false) }
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, list.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && open && list[active]) { e.preventDefault(); pick(list[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }
  return (
    <div style={{ position: 'relative' }}>
      <input id={inputId} role="combobox" aria-expanded={open} aria-controls={`${inputId}-list`} aria-autocomplete="list" autoComplete="off"
        style={inputStyle} value={value || ''} placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value, jobTitleInfo(e.target.value)); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={onKey} />
      {open && list.length > 0 && (
        <div id={`${inputId}-list`} role="listbox" style={{ position: 'absolute', zIndex: 30, right: 0, minWidth: '100%', width: 340, maxWidth: '80vw', top: '100%', marginTop: 2, maxHeight: 240, overflowY: 'auto',
          background: 'var(--color-surface, #fff)', border: '1px solid #D0D5DD', borderRadius: 8, boxShadow: '0 6px 18px rgba(16,24,40,.12)' }}>
          {list.map((j, i) => (
            <div key={j.title} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); pick(j) }} onMouseEnter={() => setActive(i)}
              style={{ padding: '6px 10px', cursor: 'pointer', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 8, background: i === active ? '#F0F7F4' : 'transparent' }}>
              <span style={{ fontWeight: 600, color: '#101828' }}>{j.title}</span>
              <span style={{ fontSize: 11.5, color: '#667085', whiteSpace: 'nowrap' }}>{j.cadre}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
