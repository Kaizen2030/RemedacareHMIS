// Who was here, by date: one audit log used in every department. Pick dates (today, 7 days, 30 days or any range),
// search a name, number or phone, 20 rows a page, and export what is on screen to CSV for auditors.
import { useEffect, useMemo, useState } from 'react'
import supabase from '../supabase'
import { useHospital } from '../context'

const PAGE = 20
const day = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
const shift = (n) => day(Date.now() - n * 86400000)
const when = (v) => (v ? new Date(v).toLocaleString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const th = { textAlign: 'left', padding: '8px 12px', fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', borderBottom: '1px solid #EAECF0', background: '#F9FAFB' }
const td = { padding: '9px 12px', fontSize: 13, color: '#344054', verticalAlign: 'top', borderTop: '1px solid #F2F4F7' }
const field = { padding: '6px 10px', fontSize: 12.5, border: '1px solid #D0D5DD', borderRadius: 8, background: '#fff', color: '#344054' }
const chip = (on) => ({ padding: '5px 12px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: `1px solid ${on ? '#0F6E56' : '#D0D5DD'}`, background: on ? '#0F6E56' : '#fff', color: on ? '#fff' : '#344054', cursor: 'pointer' })

/** Rows inside [from, to] (whole days, local time). Pure, for tests. */
export function inRange(value, from, to) {
  if (!value) return false
  const d = day(value)
  return (!from || d >= from) && (!to || d <= to)
}

/**
 * table / dateField: where the events are. select: columns. match(row): extra filter (e.g. this department).
 * columns: [{ label, value: (row) => node, text?: (row) => string for CSV/search }]. title: heading.
 */
export default function HistoryLog({ title = 'History', table, dateField = 'created_at', select = '*', match = null, columns = [], label = 'history' }) {
  const { hospitalId } = useHospital()
  const [from, setFrom] = useState(shift(0))
  const [to, setTo] = useState(shift(0))
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState(null)
  const [people, setPeople] = useState({})

  useEffect(() => {
    if (!hospitalId || !table) return undefined
    let live = true
    setRows(null)
    let query = supabase.from(table).select(select).eq('hospital_id', hospitalId)
    if (from) query = query.gte(dateField, new Date(`${from}T00:00:00`).toISOString())
    if (to) query = query.lte(dateField, new Date(`${to}T23:59:59.999`).toISOString())
    query.order(dateField, { ascending: false }).limit(3000).then(async ({ data, error }) => {
      if (!live) return
      const list = (error ? [] : data || []).filter((r) => inRange(r[dateField], from, to) && (!match || match(r)))
      setRows(list)
      // names, numbers and phones for rows that only carry patient_id
      const ids = [...new Set(list.map((r) => r.patient_id).filter(Boolean))].filter((id) => !people[id])
      if (ids.length) {
        const { data: pats } = await supabase.from('patients').select('id, full_name, patient_no, patient_number, phone').in('id', ids.slice(0, 500))
        if (live && pats) setPeople((prev) => ({ ...prev, ...Object.fromEntries(pats.map((p) => [p.id, p])) }))
      }
    }, () => { if (live) setRows([]) })
    return () => { live = false }
  }, [hospitalId, table, dateField, select, from, to]) // eslint-disable-line react-hooks/exhaustive-deps

  const who = (r) => {
    const p = people[r.patient_id] || r.patients || {}
    return { name: r.patient_name || p.full_name || 'Unknown patient', no: p.patient_no || p.patient_number || '', phone: p.phone || '' }
  }
  const text = (c, r) => String(c.text ? c.text(r) : c.value(r) ?? '')
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s || !rows) return rows || []
    return rows.filter((r) => {
      const w = who(r)
      return [w.name, w.no, w.phone, ...columns.map((c) => text(c, r))].join(' ').toLowerCase().includes(s)
    })
  }, [rows, q, people]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(0) }, [q, from, to])
  const pages = Math.max(1, Math.ceil(shown.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const quick = [['Today', 0, 0], ['7 days', 6, 0], ['30 days', 29, 0]]

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const head = ['Date', 'Patient', 'Patient no', 'Phone', ...columns.map((c) => c.label)]
    const body = shown.map((r) => { const w = who(r); return [when(r[dateField]), w.name, w.no, w.phone, ...columns.map((c) => text(c, r))] })
    const blob = new Blob([[head, ...body].map((line) => line.map(esc).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${label}-${from || 'start'}-to-${to || 'today'}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <section aria-label={title} style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', padding: '12px 14px', borderBottom: '1px solid #EAECF0' }}>
        <b style={{ fontSize: 14, color: '#101828', marginRight: 6 }}>{title}</b>
        <div role="group" aria-label="Dates" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {quick.map(([name, back, end]) => <button key={name} type="button" style={chip(from === shift(back) && to === shift(end))} onClick={() => { setFrom(shift(back)); setTo(shift(end)) }}>{name}</button>)}
          <button type="button" style={chip(!from && !to)} onClick={() => { setFrom(''); setTo('') }}>All</button>
        </div>
        <input type="date" aria-label="From date" style={field} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="To date" style={field} value={to} onChange={(e) => setTo(e.target.value)} />
        <input aria-label={`Search in ${title}`} placeholder="Name, number or phone" style={{ ...field, flex: '1 1 180px', minWidth: 160 }} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" style={chip(false)} onClick={exportCsv} disabled={!shown.length}>Export CSV</button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table aria-label={`${title} list`} style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
          <thead><tr><th style={th}>Date</th><th style={th}>Patient</th>{columns.map((c) => <th key={c.label} style={th}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows === null && <tr><td style={td} colSpan={columns.length + 2}>Loading…</td></tr>}
            {rows !== null && shown.length === 0 && <tr><td style={{ ...td, color: '#667085' }} colSpan={columns.length + 2}>No patients for these dates{q ? ' and search' : ''}.</td></tr>}
            {shown.slice(cur * PAGE, cur * PAGE + PAGE).map((r, i) => {
              const w = who(r)
              return (
                <tr key={r.id || i}>
                  <td style={{ ...td, whiteSpace: 'nowrap', fontSize: 12, color: '#475467' }}>{when(r[dateField])}</td>
                  <td style={td}><div style={{ fontWeight: 700, color: '#101828' }}>{w.name}</div><div style={{ fontSize: 11.5, color: '#667085' }}>{[w.no, w.phone].filter(Boolean).join(' · ')}</div></td>
                  {columns.map((c) => <td key={c.label} style={td}>{c.value(r) ?? '—'}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', borderTop: '1px solid #EAECF0', fontSize: 12, color: '#667085' }}>
        <span>{shown.length ? `${cur * PAGE + 1}–${Math.min(shown.length, (cur + 1) * PAGE)} of ${shown.length}` : '0'} · {new Set(shown.map((r) => r.patient_id || who(r).name)).size} patient(s)</span>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span>Page {cur + 1} of {pages}</span>
          <button type="button" style={chip(false)} disabled={cur === 0} onClick={() => setPage(cur - 1)}>Previous</button>
          <button type="button" style={chip(false)} disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next</button>
        </span>
      </div>
    </section>
  )
}
