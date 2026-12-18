// Clerking in clickable sections. ClerkingSections = the doctor fills it, ClerkingPaste = split a whole note into the
// boxes, ClerkingView = anyone reads it: one line per section, click to open. The text rules are in utils/clerking.js.
import { useEffect, useId, useRef, useState } from 'react'
import { CLERKING, GROUP_LABEL, composeNotes, filledSections, hasPhrase, parseNotes, sectionsForPatient, splitFullNote, togglePhrase } from '../utils/clerking'

const card = { border: '1px solid #E4E7EC', borderRadius: 10, background: '#fff', marginBottom: 12, overflow: 'hidden' }
const rowBtn = { width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', fontSize: 13 }
const link = { border: 0, background: 'transparent', color: '#0F6E56', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: '2px 4px', fontFamily: 'inherit' }
const chipStyle = (on) => ({ fontSize: 12, fontWeight: 600, padding: '3px 10px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${on ? '#0F6E56' : '#D0D5DD'}`, background: on ? '#E1F5EE' : '#fff', color: on ? '#0F6E56' : '#344054' })
const area = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #D0D5DD', borderRadius: 8, fontSize: 13, lineHeight: 1.5, fontFamily: 'inherit', resize: 'vertical' }
const oneLine = { flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 12.5 }

const Arrow = ({ open }) => <span aria-hidden="true" style={{ color: '#667085', fontSize: 11, width: 10, flexShrink: 0 }}>{open ? '▾' : '▸'}</span>

export function ClerkingSections({ group, value, onChange, patient = null, suggestions = {}, startOpen = false }) {
  const id = useId()
  const [data, setData] = useState(() => parseNotes(group, value))
  const [open, setOpen] = useState(() => (startOpen ? { [CLERKING[group][0].key]: true } : {}))
  const sent = useRef(value)
  // the text changed outside this box (draft loaded, summary copied in, full note split): read it again
  useEffect(() => {
    if (value === sent.current) return
    sent.current = value
    setData(parseNotes(group, value))
  }, [group, value])

  const set = (key, text) => {
    const next = { ...data, [key]: text }
    setData(next)
    sent.current = composeNotes(group, next)
    onChange(sent.current)
  }
  const shown = sectionsForPatient(group, patient, data)
  const filled = shown.filter((sec) => data[sec.key]?.trim()).length
  const allOpen = shown.every((sec) => open[sec.key])

  return (
    <div role="group" aria-label={GROUP_LABEL[group]} style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', background: '#F9FAFB', borderBottom: '1px solid #E4E7EC' }}>
        <b style={{ fontSize: 13, color: '#101828' }}>{GROUP_LABEL[group]}</b>
        <span style={{ fontSize: 12, color: '#667085' }}>{filled} of {shown.length} filled</span>
        <button type="button" style={{ ...link, marginLeft: 'auto' }} onClick={() => setOpen(allOpen ? {} : Object.fromEntries(shown.map((sec) => [sec.key, true])))}>{allOpen ? 'Close all' : 'Open all'}</button>
      </div>
      {shown.map((sec, i) => {
        const text = data[sec.key] || ''
        const isOpen = Boolean(open[sec.key])
        const chips = [...new Set([...(suggestions[sec.key] || []), ...sec.chips])]
        return (
          <div key={sec.key} style={{ borderTop: i ? '1px solid #F2F4F7' : 0 }}>
            <button type="button" style={rowBtn} aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [sec.key]: !o[sec.key] }))}>
              <Arrow open={isOpen} />
              <span style={{ fontWeight: 700, color: text.trim() ? '#0F6E56' : '#344054', flexShrink: 0 }}>{sec.label}</span>
              {!isOpen && <span style={{ ...oneLine, color: text.trim() ? '#475467' : '#667085' }}>{text.trim().replace(/\n/g, ' ') || 'Not filled'}</span>}
            </button>
            {isOpen && (
              <div style={{ padding: '0 12px 10px 30px' }}>
                {chips.length > 0 && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
                    {chips.map((c) => {
                      const on = hasPhrase(text, c)
                      return <button key={c} type="button" aria-pressed={on} style={chipStyle(on)} onClick={() => set(sec.key, togglePhrase(text, c))}>{c}</button>
                    })}
                  </div>
                )}
                <textarea id={`${id}-${sec.key}`} aria-label={sec.label} rows={Math.min(8, Math.max(2, Math.ceil(text.length / 100) + text.split('\n').length - 1))} style={area}
                  placeholder={sec.hint} value={text} onChange={(e) => set(sec.key, e.target.value)} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Type or paste the whole note once; its headings decide which box each part goes to. */
export function ClerkingPaste({ onSplit, children = null }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const split = () => {
    const note = splitFullNote(text)
    if (!note.found) { setMsg('No headings found. Add headings such as "Past history:" or "Examination:".'); return }
    onSplit(note)
    setText('')
    setOpen(false)
    setMsg('Split into the boxes. Check each one before you save.')
  }
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" aria-expanded={open} style={chipStyle(open)} onClick={() => { setOpen(!open); setMsg('') }}>Paste full notes</button>
        {children}
        {msg && <span role="status" style={{ fontSize: 12, color: '#475467' }}>{msg}</span>}
      </div>
      {open && (
        <div style={{ marginTop: 6 }}>
          <textarea aria-label="Full notes" rows={6} style={area} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Presenting complaint: ...\nPast history: ...\nDrug history: ...\nExamination: ...'} />
          <button type="button" disabled={!text.trim()} style={{ ...chipStyle(true), marginTop: 4, opacity: text.trim() ? 1 : 0.5 }} onClick={split}>Split into boxes</button>
        </div>
      )}
    </div>
  )
}

/** Read-only: one line per section, click to open. Shows nothing when there are no notes. */
export function ClerkingView({ history, exam, plan }) {
  const [open, setOpen] = useState({})
  const rows = Object.entries({ history, exam, plan }).flatMap(([group, text]) => filledSections(group, text).map((sec) => ({ ...sec, id: `${group}-${sec.key}` })))
  if (!rows.length) return null
  return (
    <div role="group" aria-label="Clinical notes" style={{ ...card, margin: '6px 0' }}>
      {rows.map((r, i) => (
        <div key={r.id} style={{ borderTop: i ? '1px solid #F2F4F7' : 0 }}>
          <button type="button" style={{ ...rowBtn, padding: '6px 10px' }} aria-expanded={Boolean(open[r.id])} onClick={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))}>
            <Arrow open={open[r.id]} />
            <span style={{ fontWeight: 700, color: '#344054', fontSize: 12.5, flexShrink: 0 }}>{r.label}</span>
            {!open[r.id] && <span style={{ ...oneLine, color: '#667085' }}>{r.text.replace(/\n/g, ' ')}</span>}
          </button>
          {open[r.id] && <div style={{ padding: '0 10px 8px 28px', fontSize: 13, lineHeight: 1.5, color: '#101828', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.text}</div>}
        </div>
      ))}
    </div>
  )
}
