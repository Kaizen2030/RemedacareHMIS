// Stock kept outside the main pharmacy: what each place has, requests and deliveries, entries to finish (doctor's signature,
// unknown patients), the drug flow report and the list of places. Rules live in 20270104000000_department_stock.sql.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import supabase from '../../supabase'
import { fetchAll } from '../../utils/fetchAll'
import { matchesDrugSearch } from '../../utils/pharmacy'
import PatientSearch from '../../components/PatientSearch'
import DrugPhoto from '../../components/DrugPhoto'
import GiveFromStock, { readPlace, savePlace } from '../../components/GiveFromStock'
import { C, Chip, s } from '../ncd/ui'
import { PHARMACY_PLACES } from '../../data/hospitalWorkforce'
import { BILL_LABEL, MAIN, MOVE_LABEL, expiryState, flowCsv, flowTotals, missingOf, stockError } from '../../utils/departmentStock'
import PlaceDrugList, { addStandardList, fillFromMain, mainStockOf } from './PlaceDrugList'
import PaginationBar, { paginateItems } from '../../components/PaginationBar'
import { listKeyFor, PHARMACY_LISTS, setupPlan } from '../../data/pharmacyLists'

const hm = (v) => (v ? new Date(v).toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
const dmy = (v) => new Date(v).toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' })
const kes = (v) => `KES ${Math.round(Number(v || 0)).toLocaleString('en-KE')}`
const ghost = { ...s.btn, ...s.ghost, padding: '5px 10px' }
const row = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', borderTop: `1px solid ${C.border}`, padding: '8px 0' }
// the drug list is a table like Inventory: one row per drug, actions on the right, long lists in pages
const PILL = { green: ['#E7F6EC', '#0F6E56'], red: ['#FDECEC', '#B42318'], yellow: ['#FFF4E0', '#B54708'], blue: ['#EFF6FF', '#2563EB'], gray: ['#F3F4F6', '#475467'] }
function Pill({ tone = 'gray', children }) {
  const [bg, color] = PILL[tone] || PILL.gray
  return <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: bg, color, whiteSpace: 'nowrap' }}>{children}</span>
}
const tbl = {
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { padding: '9px 12px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: C.sub, textTransform: 'uppercase', letterSpacing: '.5px', borderBottom: `2px solid ${C.border}`, background: '#FAFBFD', whiteSpace: 'nowrap' },
  td: { padding: '10px 12px', borderBottom: `1px solid ${C.border}`, fontSize: 13, verticalAlign: 'middle' },
}
const STOCK_FILTERS = { all: 'All', low: 'Low', expiry: 'Expired / expiring', controlled: 'Controlled', empty: 'Out of stock' }
const URGENCY = { routine: ['gray', 'Routine'], urgent: ['yellow', 'Urgent'], emergency: ['red', 'Emergency'] }

/** Names for patient ids (movements keep only the id). */
async function patientNames(ids) {
  const list = [...new Set(ids.filter(Boolean))].slice(0, 300)
  if (!list.length) return {}
  const { data } = await supabase.from('patients').select('id, full_name').in('id', list)
  return Object.fromEntries((data || []).map((p) => [p.id, p.full_name]))
}

// ------------------------------------------------------------------ request or send
function DrugPicker({ meds, taken, onPick }) {
  const [q, setQ] = useState('')
  const found = q.trim().length < 2 ? [] : meds.filter((m) => !taken.has(m.id) && matchesDrugSearch(q, m)).slice(0, 8)
  return (
    <div style={{ position: 'relative' }}>
      <label style={s.label} htmlFor="mv-drug">Add medicine</label>
      <input id="mv-drug" autoComplete="off" style={s.input} value={q} placeholder="Type the name" onChange={(e) => setQ(e.target.value)} />
      {found.length > 0 && <div role="listbox" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 30, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, boxShadow: '0 12px 24px rgba(15,23,42,.12)' }}>
        {found.map((m) => <button key={m.id} type="button" role="option" aria-selected="false" onClick={() => { onPick(m); setQ('') }} style={{ display: 'flex', gap: 8, alignItems: 'center', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', background: 'none', color: C.text, cursor: 'pointer', fontSize: 13 }}>
          <DrugPhoto item={m} size={28} zoom={false} /><span style={{ flex: 1 }}>{m.drug_name}</span>{m.controlled_drug && <Chip tone="yellow">Controlled</Chip>}</button>)}
      </div>}
    </div>
  )
}

function MoveForm({ mode, hospitalId, places, meds, place, start = [], isPharm, myName, onDone, onCancel, setErr }) {
  const asking = mode === 'request'
  const [from, setFrom] = useState(asking || isPharm ? MAIN : place)
  const [to, setTo] = useState(asking ? place : isPharm ? place : MAIN)
  const [lines, setLines] = useState(start)
  const [urgency, setUrgency] = useState('routine')
  const [patient, setPatient] = useState(null)
  const [note, setNote] = useState('')
  const [stock, setStock] = useState({})
  const [busy, setBusy] = useState(false)
  const names = [MAIN, ...places.map((p) => p.name)]
  useEffect(() => {
    let live = true
    if (from === MAIN) { setStock(Object.fromEntries(meds.map((m) => [m.id, Number(m.quantity_in_stock || 0)]))); return undefined }
    void supabase.from('ward_stock').select('inventory_id, quantity').eq('hospital_id', hospitalId).eq('ward', from).then(({ data }) => { if (live) setStock(Object.fromEntries((data || []).map((r) => [r.inventory_id, Number(r.quantity)]))) })
    return () => { live = false }
  }, [from, hospitalId, meds])
  const set = (id, quantity) => setLines((l) => l.map((x) => (x.inventory_id === id ? { ...x, quantity } : x)))
  async function save() {
    setErr('')
    if (from === to) { setErr('Choose two different places.'); return }
    if (!lines.length || lines.some((l) => !(Number(l.quantity) > 0))) { setErr('Add the medicines and their quantities.'); return }
    if (!asking && to === MAIN && !note.trim()) { setErr('Say why it is being returned.'); return }
    setBusy(true)
    const p_lines = lines.map((l) => ({ inventory_id: l.inventory_id, quantity: Number(l.quantity) }))
    const { error } = asking
      ? await supabase.rpc('stock_request_create', { p_hospital: hospitalId, p_to: to, p_lines, p_urgency: urgency, p_patient: patient?.id || null, p_note: note || null, p_from: from, p_name: myName || null })
      : await supabase.rpc('stock_send', { p_hospital: hospitalId, p_from: from, p_to: to, p_lines, p_note: note || null, p_name: myName || null })
    setBusy(false)
    if (error) setErr(stockError(error)); else onDone(asking ? `Requested from ${from}.` : `Sent to ${to}. Someone there must confirm it arrived.`)
  }
  return (
    <div style={{ ...s.card, marginBottom: 12 }}>
      <h2 style={s.h2}>{asking ? 'Request drugs' : 'Send drugs'}</h2>
      <div style={s.grid(170)}>
        <div><label style={s.label} htmlFor="mv-from">From</label><select id="mv-from" style={s.input} value={from} onChange={(e) => setFrom(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></div>
        <div><label style={s.label} htmlFor="mv-to">To</label><select id="mv-to" style={s.input} value={to} onChange={(e) => setTo(e.target.value)}>{names.filter((n) => !asking || n !== MAIN).map((n) => <option key={n}>{n}</option>)}</select></div>
        {asking && <div><label style={s.label} htmlFor="mv-urgency">How soon</label><select id="mv-urgency" style={s.input} value={urgency} onChange={(e) => setUrgency(e.target.value)}>{Object.entries(URGENCY).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</select></div>}
        {asking && <div><label style={s.label} htmlFor="mv-patient">For a patient (optional)</label><PatientSearch id="mv-patient" hospitalId={hospitalId} inputStyle={s.input} value={patient} onPick={setPatient} /></div>}
        <div><label style={s.label} htmlFor="mv-note">{!asking && to === MAIN ? 'Why returned' : 'Note'}</label><input id="mv-note" style={s.input} value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <DrugPicker meds={meds} taken={new Set(lines.map((l) => l.inventory_id))} onPick={(m) => setLines((l) => [...l, { inventory_id: m.id, drug_name: m.drug_name, quantity: '' }])} />
      </div>
      <div style={{ marginTop: 8 }}>
        {lines.map((l) => {
          const have = stock[l.inventory_id] || 0
          return (
            <div key={l.inventory_id} style={row}>
              <DrugPhoto item={meds.find((m) => m.id === l.inventory_id)} name={l.drug_name} size={34} />
              <span style={{ flex: '1 1 160px', minWidth: 0 }}><b>{l.drug_name}</b><div style={{ ...s.sub, color: Number(l.quantity) > have ? C.danger : C.sub }}>{have} at {from}</div></span>
              <input aria-label={`Quantity of ${l.drug_name}`} type="number" min="0" style={{ ...s.input, width: 90 }} value={l.quantity} onChange={(e) => set(l.inventory_id, e.target.value)} />
              <button type="button" aria-label={`Remove ${l.drug_name}`} style={ghost} onClick={() => setLines((x) => x.filter((y) => y.inventory_id !== l.inventory_id))}>✕</button>
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
        <button type="button" style={{ ...s.btn, ...s.ghost }} onClick={onCancel}>Cancel</button>
        <button type="button" style={{ ...s.btn, ...s.pri }} disabled={busy} onClick={save}>{busy ? 'Saving…' : asking ? 'Send request' : 'Send'}</button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ what a place has
const ACTIONS = { count: 'Count', expired: 'Expired', wasted: 'Broken / wasted', level: 'Level & charging', remove: 'Remove from list' }
const PHARM_ONLY = ['level', 'remove']

function StockAction({ act, myName, onDone, onCancel, setErr }) {
  const { item, kind } = act
  const [qty, setQty] = useState(kind === 'expired' && item.exp.expired ? String(item.exp.expired) : kind === 'level' ? String(Number(item.par_level)) : '')
  const [reason, setReason] = useState('')
  const [bill, setBill] = useState(item.bill_patient !== false)
  const diff = kind === 'count' && qty !== '' ? Number(qty) - Number(item.quantity) : 0
  async function save() {
    setErr('')
    if (kind === 'remove') {
      if (Number(item.quantity) > 0) { setErr(`${Number(item.quantity)} still here: return them to ${MAIN} first (Return or lend).`); return }
      const { error } = await supabase.from('ward_stock').update({ par_level: 0, active: false }).eq('id', item.id)
      if (error) setErr(stockError(error)); else onDone(`${item.drug_name}: off the list.`)
      return
    }
    if (qty === '' || Number(qty) < 0) { setErr('Enter the quantity.'); return }
    if (kind === 'count' && diff && !reason.trim()) { setErr('The count is different: give the reason.'); return }
    if (kind === 'wasted' && !reason.trim()) { setErr('Say what happened.'); return }
    const { error } = kind === 'level' ? await supabase.from('ward_stock').update({ par_level: Number(qty), bill_patient: bill }).eq('id', item.id)
      : kind === 'count' ? await supabase.rpc('dept_count', { p_stock: item.id, p_counted: Number(qty), p_reason: reason || null, p_name: myName || null })
        : await supabase.rpc('dept_remove', { p_stock: item.id, p_kind: kind, p_qty: Number(qty), p_reason: reason || null, p_name: myName || null })
    if (error) setErr(stockError(error)); else onDone(`${item.drug_name}: saved.`)
  }
  if (kind === 'remove') return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={s.sub}>This place will no longer keep {item.drug_name}.</span>
      <span style={{ display: 'flex', gap: 6 }}><button type="button" style={{ ...s.btn, ...s.ghost }} onClick={onCancel}>Cancel</button><button type="button" style={{ ...s.btn, ...s.danger }} onClick={save}>Remove</button></span>
    </div>
  )
  return (
    <div>
      <div style={s.grid(170)}>
        <div><label style={s.label} htmlFor="sa-qty">{{ count: 'Counted', level: 'Keep this many' }[kind] || 'Quantity'}</label><input id="sa-qty" type="number" min="0" style={s.input} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
        {kind === 'level' ? <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} />Charge the patient when used</label>
          : <div><label style={s.label} htmlFor="sa-reason">{kind === 'count' ? 'Reason if different' : 'What happened'}</label><input id="sa-reason" style={s.input} value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
      </div>
      {kind === 'count' && qty !== '' && <div style={{ fontSize: 12, marginTop: 4, color: diff ? C.danger : C.success }}>{diff ? `${Math.abs(diff)} ${diff < 0 ? 'missing' : 'extra'}` : 'Correct'}</div>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}><button type="button" style={{ ...s.btn, ...s.ghost }} onClick={onCancel}>Cancel</button><button type="button" style={{ ...s.btn, ...s.pri }} onClick={save}>Save</button></div>
    </div>
  )
}

export function StockTab({ hospitalId, places, meds, isPharm, myName, me, setErr, fixedPlace }) {
  const [place, setPlace] = useState(() => readPlace())
  const [rows, setRows] = useState([])
  const [moves, setMoves] = useState([])
  const [names, setNames] = useState({})
  const [q, setQ] = useState('')
  const [act, setAct] = useState(null)       // { item, kind }
  const [form, setForm] = useState('')       // request | send
  const [undo, setUndo] = useState(null)     // { id, reason }
  const [msg, setMsg] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const [movesPage, setMovesPage] = useState(1)
  const current = fixedPlace || (places.some((p) => p.name === place) ? place : places[0]?.name || '')
  const load = useCallback(async () => {
    if (!current) return
    const [w, m] = await Promise.all([
      supabase.from('ward_stock').select('*, ward_stock_batches(batch_number, expiry_date, quantity)').eq('hospital_id', hospitalId).eq('ward', current).order('drug_name'),
      supabase.from('ward_stock_moves').select('*, ward_stock!inner(ward, drug_name)').eq('hospital_id', hospitalId).eq('ward_stock.ward', current).order('created_at', { ascending: false }).limit(200),
    ])
    if (w.error) { setErr(stockError(w.error)); return }
    setRows((w.data || []).map((r) => ({ ...r, exp: expiryState(r.ward_stock_batches) })))
    setMoves(m.data || [])
    setNames(await patientNames((m.data || []).map((x) => x.patient_id)))
  }, [hospitalId, current, setErr])
  useEffect(() => { void load() }, [load])
  const done = (m) => { setAct(null); setForm(''); setUndo(null); setMsg(m); void load() }
  const photo = (r) => meds.find((x) => x.id === r.inventory_id)
  const active = rows.filter((r) => Number(r.quantity) > 0 || Number(r.par_level) > 0)
  const low = active.filter((r) => r.active !== false && Number(r.quantity) > 0 && Number(r.quantity) < Number(r.par_level))
  // everything below its level, empty shelves included: what a request should ask for
  const needs = active.filter((r) => r.active !== false && Number(r.quantity) < Number(r.par_level))
  const empty = active.filter((r) => !(Number(r.quantity) > 0))
  const expiring = active.filter((r) => r.exp.expired > 0 || r.exp.soon)
  const pass = {
    all: () => true,
    low: (r) => r.active !== false && Number(r.quantity) > 0 && Number(r.quantity) < Number(r.par_level),
    expiry: (r) => r.exp.expired > 0 || r.exp.soon,
    controlled: (r) => Boolean(photo(r)?.controlled_drug),
    empty: (r) => !(Number(r.quantity) > 0),
  }[filter] || (() => true)
  const shown = rows.filter((r) => (Number(r.quantity) > 0 || Number(r.par_level) > 0) && (!q.trim() || matchesDrugSearch(q, r)) && pass(r))
  const paged = paginateItems(shown, page, pageSize)
  const movesPaged = paginateItems(moves, movesPage, 25)
  useEffect(() => { setPage(1) }, [q, filter, current])
  async function undoGive() {
    setErr('')
    const { error } = await supabase.rpc('dept_undo_give', { p_move: undo.id, p_reason: undo.reason, p_name: myName || null })
    if (error) setErr(stockError(error)); else done('Undone: the stock is back and the charge is off the bill.')
  }
  if (!places.length) return <div style={{ ...s.card, ...s.sub }}>{isPharm ? 'Add your wards, theatre, emergency and other pharmacies under Places.' : 'The pharmacy has not added any places yet.'}</div>
  return (
    <div>
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', marginBottom: 12 }}>
        {!fixedPlace && <div style={{ flex: '0 1 240px' }}><label style={s.label} htmlFor="st-place">Place</label><select id="st-place" style={s.input} value={current} onChange={(e) => { setPlace(e.target.value); savePlace(e.target.value); setAct(null); setForm(''); setMsg('') }}>{places.map((p) => <option key={p.id} value={p.name}>{p.name}{p.kind === 'satellite' ? ' (pharmacy)' : ''}</option>)}</select></div>}
        <div style={{ flex: 1 }} />
        {isPharm && <button type="button" style={{ ...s.btn, ...s.ghost }} onClick={() => { setMsg(''); setForm(form === 'list' ? '' : 'list') }}>Drug list</button>}
        <button type="button" style={{ ...s.btn, ...s.ghost }} onClick={() => setForm('send')}>{isPharm ? 'Send drugs' : 'Return or lend'}</button>
        <button type="button" style={{ ...s.btn, ...s.pri }} onClick={() => setForm('request')}>Request drugs{needs.length ? ` (${needs.length} low)` : ''}</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
        {[
          ['Drugs here', active.length, 'on this list', C.text, 'all'],
          ['Low stock', low.length, 'below the level', '#B54708', 'low'],
          ['Out of stock', empty.length, 'none on the shelf', C.danger, 'empty'],
          ['Expired / expiring', expiring.length, 'within 90 days', C.danger, 'expiry'],
        ].map(([lbl, val, sub, color, key]) => (
          <button key={lbl} type="button" onClick={() => setFilter(key)} style={{ textAlign: 'left', background: C.surface, border: `1px solid ${filter === key ? C.primary : C.border}`, borderRadius: 12, padding: '10px 14px', cursor: 'pointer', color: C.text }}>
            <div style={{ fontSize: 12, color: C.sub, fontWeight: 500 }}>{lbl}</div>
            <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2, marginTop: 2, color }}>{val}</div>
            <div style={{ fontSize: 11, color }}>{sub}</div>
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <input aria-label="Search stock" placeholder="Search by drug name, generic, abbreviation…" style={{ ...s.input, flex: '1 1 260px', width: 'auto' }} value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Show" style={{ ...s.input, flex: '0 1 200px', width: 'auto' }} value={filter} onChange={(e) => setFilter(e.target.value)}>{Object.entries(STOCK_FILTERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {form === 'list' && <PlaceDrugList key={current} hospitalId={hospitalId} place={current} meds={meds} myName={myName} setErr={setErr} onDone={() => void load()} onClose={() => setForm('')} />}
      {(form === 'request' || form === 'send') && <MoveForm key={form + current} mode={form} hospitalId={hospitalId} places={places} meds={meds} place={current} isPharm={isPharm} myName={myName} setErr={setErr} onDone={done} onCancel={() => setForm('')}
        start={form === 'request' ? needs.map((r) => ({ inventory_id: r.inventory_id, drug_name: r.drug_name, quantity: String(Number(r.par_level) - Number(r.quantity)) })) : []} />}
      <div style={s.card}>
        <h2 style={s.h2}>In stock <span style={{ ...s.sub, fontWeight: 400 }}>{shown.length} drug{shown.length === 1 ? '' : 's'}{low.length ? ` · ${low.length} low` : ''}</span></h2>
        <div style={{ overflowX: 'auto' }}>
        <table style={tbl.table}>
          <thead><tr>{['Photo', 'Drug name', 'Category', 'Safety', 'Stock', 'Level', 'Next expiry', 'Charged', 'Status', 'Actions'].map((h, i) => <th key={h} style={h === 'Actions' ? { ...tbl.th, textAlign: 'right', position: 'sticky', right: 0 } : tbl.th}>{h}</th>)}</tr></thead>
          <tbody>
          {paged.items.map((r) => {
            const m = photo(r) || {}
            const qty = Number(r.quantity)
            const level = Number(r.par_level)
            const status = r.exp.expired > 0 ? ['red', `${r.exp.expired} expired`] : !(qty > 0) ? ['red', 'Out of stock'] : level > 0 && qty < level ? ['yellow', 'Low'] : r.exp.soon ? ['yellow', 'Expiring'] : ['green', 'In stock']
            return (
            <Fragment key={r.id}>
            <tr>
              <td style={{ ...tbl.td, width: 56 }}><DrugPhoto item={photo(r)} name={r.drug_name} size={40} /></td>
              <td style={tbl.td}>
                <div style={{ fontWeight: 600 }}>{r.drug_name}</div>
                {m.generic_name && <div style={{ fontSize: 11, color: C.sub }}>{m.generic_name}</div>}
                {m.strength && <div style={{ fontSize: 11, color: C.sub }}>{m.strength}</div>}
              </td>
              <td style={tbl.td}>{m.category ? <Pill tone="blue">{m.category}</Pill> : '—'}</td>
              <td style={tbl.td}>
                {m.dosage_form ? <Pill>{m.dosage_form}</Pill> : '—'}
                {(m.controlled_drug || m.requires_cold_chain) && <div style={{ display: 'flex', gap: 4, marginTop: 5, flexWrap: 'wrap' }}>
                  {m.controlled_drug && <Pill tone="red">Controlled</Pill>}
                  {m.requires_cold_chain && <Pill tone="blue">Cold chain</Pill>}
                </div>}
              </td>
              <td style={{ ...tbl.td, whiteSpace: 'nowrap' }}><span style={{ fontWeight: 700, color: !(qty > 0) ? C.danger : level > 0 && qty < level ? '#B54708' : C.text }}>{qty}</span>
                {level > 0 && qty < level && <div style={{ fontSize: 11, color: C.sub }}>Request {level - qty}</div>}</td>
              <td style={{ ...tbl.td, whiteSpace: 'nowrap' }}>{level > 0 ? level : '—'}</td>
              <td style={{ ...tbl.td, whiteSpace: 'nowrap', color: r.exp.soon ? '#B54708' : undefined }}>{r.exp.next ? dmy(r.exp.next) : '—'}</td>
              <td style={tbl.td}>{r.bill_patient === false ? 'No' : 'Yes'}</td>
              <td style={tbl.td}><Pill tone={status[0]}>{status[1]}</Pill></td>
              <td style={{ ...tbl.td, textAlign: 'right', position: 'sticky', right: 0, background: C.surface }}>
                <select aria-label={`Actions for ${r.drug_name}`} style={{ ...s.input, width: 110, padding: '6px 8px' }} value="" onChange={(e) => { setMsg(''); setAct({ item: r, kind: e.target.value }) }}>
                  <option value="">Actions</option>
                  {qty > 0 && <option value="give">Give to patient</option>}
                  {Object.entries(ACTIONS).filter(([k]) => !PHARM_ONLY.includes(k) || isPharm).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </td>
            </tr>
            {act?.item.id === r.id && <tr><td colSpan={10} style={{ ...tbl.td, background: '#FAFBFD' }}>
              <b style={{ display: 'block', marginBottom: 6 }}>{act.kind === 'give' ? 'Give' : ACTIONS[act.kind]}: {r.drug_name}</b>
              {act.kind === 'give' ? <GiveFromStock key={r.id} hospitalId={hospitalId} row={r} myName={myName} onDone={done} onCancel={() => setAct(null)} />
                : <StockAction key={act.kind + r.id} act={act} myName={myName} setErr={setErr} onDone={done} onCancel={() => setAct(null)} />}
            </td></tr>}
            </Fragment>
            )
          })}
          </tbody>
        </table>
        </div>
        {shown.length > pageSize || pageSize !== 25 ? <PaginationBar page={paged.page} pageSize={pageSize} total={shown.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1) }} pageSizeOptions={[25, 50, 100]} compact /> : null}
        {!shown.length && <div style={s.sub}>{q || filter !== 'all' ? 'Nothing matches.' : isPharm ? 'No drug list yet. Open Drug list and add the standard list for this place.' : 'Nothing here yet. Request drugs from the pharmacy.'}</div>}
      </div>
      {moves.length > 0 && <div style={{ ...s.card, marginTop: 12 }}>
        <h2 style={s.h2}>Latest here</h2>
        <div style={{ overflowX: 'auto' }}>
        <table style={tbl.table}>
          <thead><tr>{['Time', 'What', 'Drug', 'Qty', 'Patient / reference', 'By', 'Bill', ''].map((h, i) => <th key={i} style={tbl.th}>{h}</th>)}</tr></thead>
          <tbody>
          {movesPaged.items.map((m) => (
            <tr key={m.id} style={{ opacity: m.reversed_by ? 0.6 : 1 }}>
              <td style={{ ...tbl.td, whiteSpace: 'nowrap', color: C.sub }}>{hm(m.created_at)}</td>
              <td style={tbl.td}>{MOVE_LABEL[m.kind] || m.kind}{m.reversed_by ? ' (undone)' : ''}</td>
              <td style={{ ...tbl.td, fontWeight: 600 }}>{m.ward_stock?.drug_name}</td>
              <td style={tbl.td}>{Number(m.quantity)}</td>
              <td style={tbl.td}>{[names[m.patient_id] || m.patient_label, m.reference, m.reason].filter(Boolean).join(' · ') || '—'}</td>
              <td style={tbl.td}>{m.performed_by_name || '—'}</td>
              <td style={tbl.td}>{BILL_LABEL[m.billing] && m.kind === 'use' ? <Pill tone={BILL_LABEL[m.billing][0] === 'green' ? 'green' : BILL_LABEL[m.billing][0] === 'red' ? 'red' : BILL_LABEL[m.billing][0] === 'yellow' ? 'yellow' : 'blue'}>{BILL_LABEL[m.billing][1]}</Pill> : '—'}</td>
              <td style={{ ...tbl.td, textAlign: 'right' }}>
                {m.kind === 'use' && !m.reversed_by && (isPharm || m.performed_by === me) && undo?.id !== m.id && <button type="button" style={ghost} onClick={() => setUndo({ id: m.id, reason: '' })}>Undo</button>}
                {undo?.id === m.id && <span style={{ display: 'inline-flex', gap: 6 }}><input aria-label="Why undo" placeholder="Why?" style={{ ...s.input, width: 160 }} value={undo.reason} onChange={(e) => setUndo({ ...undo, reason: e.target.value })} /><button type="button" style={{ ...s.btn, ...s.danger }} disabled={!undo.reason.trim()} onClick={undoGive}>Undo</button></span>}
              </td>
            </tr>
          ))}
          </tbody>
        </table>
        </div>
        {moves.length > 25 && <PaginationBar page={movesPaged.page} pageSize={25} total={moves.length} onPageChange={setMovesPage} compact />}
      </div>}
    </div>
  )
}

// ------------------------------------------------------------------ requests and deliveries
export function RequestsTab({ hospitalId, places, meds, isPharm, myName, me, setErr, onChanged, onlyPlace }) {
  const [rows, setRows] = useState([])
  const [names, setNames] = useState({})
  const [qty, setQty] = useState({})
  const [note, setNote] = useState({})
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [openPage, setOpenPage] = useState(1)
  const [pastPage, setPastPage] = useState(1)
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ward_topup_requests').select('*').eq('hospital_id', hospitalId).order('requested_at', { ascending: false }).limit(500)
    if (error) { setErr(stockError(error)); return }
    setRows(data || []); setNames(await patientNames((data || []).map((r) => r.patient_id)))
  }, [hospitalId, setErr])
  useEffect(() => { void load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [load])
  const isPharmacy = (n) => n === MAIN || places.some((p) => p.name === n && p.kind === 'satellite')
  const rank = { emergency: 0, urgent: 1, routine: 2 }
  const mine = (r) => !onlyPlace || [r.ward, r.from_location].some((n) => String(n || '').toLowerCase() === onlyPlace.toLowerCase())
  const open = rows.filter((r) => mine(r) && ['requested', 'issued'].includes(r.status)).sort((a, b) => rank[a.urgency] - rank[b.urgency] || new Date(a.requested_at) - new Date(b.requested_at))
  const past = rows.filter((r) => mine(r) && !['requested', 'issued'].includes(r.status))
  const openPaged = paginateItems(open, openPage, 10)
  const pastPaged = paginateItems(past, pastPage, 20)
  const key = (r, l) => `${r.id}:${r.status}:${l.inventory_id}`
  async function run(r, fn, args, ok) {
    setErr(''); setMsg(''); setBusy(r.id)
    const { error } = await supabase.rpc(fn, { p_request: r.id, p_name: myName || null, ...args })
    setBusy('')
    if (error) setErr(stockError(error)); else { setMsg(ok); setNote((n) => ({ ...n, [r.id]: '' })); void load(); onChanged?.() }
  }
  const amounts = (r, field) => Object.fromEntries(r.lines.map((l) => [l.inventory_id, Number(qty[key(r, l)] ?? l[field])]))
  return (
    <div>
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      {openPaged.items.map((r) => {
        const asked = r.status === 'requested'
        const canIssue = asked && (isPharmacy(r.from_location) ? isPharm : true)
        const canReceive = !asked && (!isPharmacy(r.ward) || isPharm)
        const short = !asked && r.lines.some((l) => Number(qty[key(r, l)] ?? l.issued) < Number(l.issued))
        return (
          <div key={r.id} style={{ ...s.card, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span><b>{r.from_location} → {r.ward}</b> <span style={s.sub}>{[hm(asked ? r.requested_at : r.issued_at), asked ? [r.requested_by_name, r.requested_role].filter(Boolean).join(', ') : r.issued_by_name && `sent by ${r.issued_by_name}`, names[r.patient_id] && `for ${names[r.patient_id]}`, r.notes].filter(Boolean).join(' · ')}</span></span>
              <span style={{ display: 'flex', gap: 5 }}>{r.urgency !== 'routine' && <Chip tone={URGENCY[r.urgency][0]}>{URGENCY[r.urgency][1]}</Chip>}<Chip tone={asked ? 'yellow' : 'blue'}>{asked ? 'Asked' : 'On the way'}</Chip></span>
            </div>
            <div style={{ marginTop: 6 }}>
              {r.lines.map((l) => {
                const item = meds.find((m) => m.id === l.inventory_id)
                return (
                  <div key={l.inventory_id} style={row}>
                    <DrugPhoto item={item} name={l.drug_name} size={32} />
                    <span style={{ flex: '1 1 160px' }}><b>{l.drug_name}</b><div style={s.sub}>{asked ? `Asked ${Number(l.requested)}${isPharm && r.from_location === MAIN ? ` · ${Number(item?.quantity_in_stock || 0)} in stock` : ''}` : `Sent ${Number(l.issued)}${l.batches?.[0]?.batch_number ? ` · batch ${l.batches.map((b) => b.batch_number).filter(Boolean).join(', ')}` : ''}`}</div></span>
                    {(canIssue || canReceive) && <input aria-label={`${asked ? 'Send' : 'Arrived'} ${l.drug_name}`} type="number" min="0" style={{ ...s.input, width: 90 }} value={qty[key(r, l)] ?? Number(asked ? l.requested : l.issued)} onChange={(e) => setQty({ ...qty, [key(r, l)]: e.target.value })} />}
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              {(isPharm || r.issued_by === me || (asked && r.requested_by === me) || canReceive) && <input aria-label="Note or reason" placeholder={short ? 'What happened to the rest?' : 'Reason, if cancelled or short'} style={{ ...s.input, flex: '1 1 180px', width: 'auto', borderColor: short && !note[r.id] ? C.danger : C.border }} value={note[r.id] || ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} />}
              {(isPharm || r.issued_by === me || (asked && r.requested_by === me)) && <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={busy === r.id || !note[r.id]?.trim()} onClick={() => run(r, 'stock_cancel', { p_reason: note[r.id] }, asked ? 'Request cancelled.' : `Cancelled: the stock is back at ${r.from_location}.`)}>{asked ? 'Cancel' : 'Take back'}</button>}
              {canIssue && <button type="button" style={{ ...s.btn, ...s.pri }} disabled={busy === r.id} onClick={() => run(r, 'stock_request_issue', { p_issued: amounts(r, 'requested') }, `Sent to ${r.ward}.`)}>Send</button>}
              {canReceive && <button type="button" style={{ ...s.btn, ...s.pri }} disabled={busy === r.id || (short && !note[r.id]?.trim())} onClick={() => run(r, 'stock_receive', { p_received: amounts(r, 'issued'), p_note: note[r.id] || null }, `Received at ${r.ward}.`)}>Confirm arrived</button>}
            </div>
          </div>
        )
      })}
      {open.length > 10 && <PaginationBar page={openPaged.page} pageSize={10} total={open.length} onPageChange={setOpenPage} compact />}
      {!open.length && <div style={{ ...s.card, ...s.sub }}>No open requests.</div>}
      {past.length > 0 && <div style={{ ...s.card, marginTop: 12 }}><h2 style={s.h2}>Finished</h2>{pastPaged.items.map((r) => (
        <div key={r.id} style={{ ...row, fontSize: 12.5 }}><span style={{ ...s.sub, minWidth: 96 }}>{hm(r.received_at || r.requested_at)}</span><span style={{ flex: '1 1 220px' }}><b>{r.from_location || MAIN} → {r.ward}</b> · {r.lines.map((l) => `${l.drug_name} × ${Number(l.received ?? l.issued ?? 0)}`).join(', ')}{r.cancel_reason ? ` · ${r.cancel_reason}` : ''}</span>
          <Chip tone={r.status === 'cancelled' ? 'gray' : r.shortage ? 'red' : 'green'}>{r.status === 'cancelled' ? 'Cancelled' : r.shortage ? 'Arrived short' : 'Arrived'}</Chip></div>))}
        {past.length > 20 && <PaginationBar page={pastPaged.page} pageSize={20} total={past.length} onPageChange={setPastPage} compact />}</div>}
    </div>
  )
}

// ------------------------------------------------------------------ signatures and unknown patients
export function FinishTab({ hospitalId, myName, setErr, canSign, onChanged }) {
  const [rows, setRows] = useState([])
  const [names, setNames] = useState({})
  const [link, setLink] = useState({})
  const [msg, setMsg] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ward_stock_moves').select('*, ward_stock(ward, drug_name)').eq('hospital_id', hospitalId).eq('kind', 'use').is('reversed_by', null)
      .or('order_status.eq.pending,billing.eq.no_patient').order('created_at').limit(200)
    if (error) { setErr(stockError(error)); return }
    setRows(data || []); setNames(await patientNames((data || []).map((r) => r.patient_id)))
  }, [hospitalId, setErr])
  useEffect(() => { void load() }, [load])
  async function run(fn, args, ok) {
    setErr(''); setMsg('')
    const { data, error } = await supabase.rpc(fn, args)
    if (error) setErr(stockError(error)); else { setMsg(typeof ok === 'function' ? ok(data || {}) : ok); void load(); onChanged?.() }
  }
  const line = (r) => <span style={{ flex: '1 1 240px' }}><b>{r.ward_stock?.drug_name} × {Number(r.quantity)}</b> · {names[r.patient_id] || r.patient_label}<div style={s.sub}>{[r.ward_stock?.ward, hm(r.created_at), r.performed_by_name && `given by ${r.performed_by_name}`, r.ordered_by && `ordered by ${r.ordered_by}`, r.reason].filter(Boolean).join(' · ')}</div></span>
  const unsigned = rows.filter((r) => r.order_status === 'pending'), unknown = rows.filter((r) => r.billing === 'no_patient' && !r.patient_id)
  return (
    <div>
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      <div style={s.card}><h2 style={s.h2}>Doctor to sign ({unsigned.length})</h2>
        {unsigned.map((r) => <div key={r.id} style={row}>{line(r)}{canSign ? <button type="button" style={{ ...s.btn, ...s.pri }} onClick={() => run('dept_sign_order', { p_move: r.id, p_name: myName || null }, 'Signed.')}>Sign order</button> : <Chip tone="yellow">Waiting</Chip>}</div>)}
        {!unsigned.length && <div style={s.sub}>Nothing to sign.</div>}</div>
      <div style={{ ...s.card, marginTop: 12 }}><h2 style={s.h2}>Unknown patients, not billed ({unknown.length})</h2>
        {unknown.map((r) => <div key={r.id} style={row}>{line(r)}
          <span style={{ flex: '1 1 220px' }}><PatientSearch id={`ln-${r.id}`} hospitalId={hospitalId} inputStyle={s.input} value={link[r.id] || null} onPick={(p) => setLink({ ...link, [r.id]: p })} /></span>
          <button type="button" style={{ ...s.btn, ...s.pri }} disabled={!link[r.id]} onClick={() => run('dept_link_patient', { p_move: r.id, p_patient: link[r.id].id }, (d) => (d.invoice_no ? `Linked and added to bill ${d.invoice_no}.` : 'Linked.'))}>Link and bill</button></div>)}
        {!unknown.length && <div style={s.sub}>Every medicine has its patient.</div>}</div>
    </div>
  )
}

// ------------------------------------------------------------------ drug flow
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

export function FlowTab({ hospitalId, setErr }) {
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(1); return iso(d) })
  const [to, setTo] = useState(() => iso(new Date()))
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [place, setPlace] = useState('')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [used, setUsed] = useState([])
  const range = useMemo(() => { const end = new Date(`${to}T00:00:00`); end.setDate(end.getDate() + 1); return { start: new Date(`${from}T00:00:00`), end } }, [from, to])
  useEffect(() => {
    if (!from || !to || from > to) return undefined
    let live = true
    setLoading(true); setErr(''); setOpen(null)
    void supabase.rpc('stock_flow', { p_hospital: hospitalId, p_from: range.start.toISOString(), p_to: range.end.toISOString() }).then(({ data, error }) => {
      if (!live) return
      setLoading(false)
      if (error) setErr(stockError(error)); else setRows(data || [])
    })
    return () => { live = false }
  }, [hospitalId, range, from, to, setErr])
  const shown = rows.filter((r) => (!place || r.location === place) && (!q.trim() || matchesDrugSearch(q, r)))
  const t = flowTotals(shown)
  async function toggle(r) {
    const k = `${r.location}:${r.inventory_id}`
    if (open === k) { setOpen(null); return }
    setOpen(k); setUsed([])
    const { data, error } = await supabase.from('ward_stock_moves').select('*, ward_stock!inner(ward, inventory_id)').eq('hospital_id', hospitalId).eq('ward_stock.ward', r.location).eq('ward_stock.inventory_id', r.inventory_id)
      .gte('created_at', range.start.toISOString()).lt('created_at', range.end.toISOString()).order('created_at', { ascending: false }).limit(200)
    if (error) { setErr(stockError(error)); return }
    const names = await patientNames((data || []).map((m) => m.patient_id))
    setUsed((data || []).map((m) => ({ ...m, who: names[m.patient_id] || m.patient_label })))
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿', flowCsv(shown)], { type: 'text/csv' })); a.download = `drug-flow-${from}-to-${to}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const n = (v) => (Number(v) ? Number(v) : '–')
  return (
    <div>
      <div style={{ ...s.card, display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', marginBottom: 12 }}>
        <div><label style={s.label} htmlFor="fl-from">From</label><input id="fl-from" type="date" style={s.input} value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label style={s.label} htmlFor="fl-to">To</label><input id="fl-to" type="date" style={s.input} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
        <div style={{ flex: '0 1 200px' }}><label style={s.label} htmlFor="fl-place">Place</label><select id="fl-place" style={s.input} value={place} onChange={(e) => setPlace(e.target.value)}><option value="">All places</option>{[...new Set(rows.map((r) => r.location))].map((l) => <option key={l}>{l}</option>)}</select></div>
        <div style={{ flex: '0 1 200px' }}><input aria-label="Search drug flow" placeholder="Search drug" style={s.input} value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={!shown.length} onClick={download}>Excel (CSV)</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginBottom: 12 }}>
        {[['Given to patients', t.given], ['Patient unknown, not billed', t.unbilled, C.warn], ['Missing', t.missing, C.danger], ['Expired or wasted', t.removed, C.warn]].map(([l, v, colour]) => (
          <div key={l} style={s.tile}><div style={s.tileLabel}>{l}</div><div style={{ ...s.tileValue, fontSize: 18, color: v && colour ? colour : C.text }}>{kes(v)}</div></div>))}
      </div>
      <div style={{ ...s.card, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead><tr>{['Medicine', 'Place', 'Opening', 'Received', 'Given', 'Dispensed', 'Sent out', 'Expired / wasted', 'Missing', 'Left'].map((h) => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
          <tbody>{shown.flatMap((r) => {
            const k = `${r.location}:${r.inventory_id}`, miss = missingOf(r)
            return [
              <tr key={k}>
                <td style={s.td}>{r.kind === 'main' ? <b>{r.drug_name}</b> : <button type="button" aria-expanded={open === k} onClick={() => toggle(r)} style={{ border: 'none', background: 'none', padding: 0, color: C.primary, fontWeight: 700, cursor: 'pointer', textAlign: 'left', fontSize: 12.5 }}>{r.drug_name}</button>}</td>
                <td style={s.td}>{r.location}</td><td style={s.td}>{n(r.opening)}</td><td style={s.td}>{n(r.received)}</td><td style={s.td}>{n(r.given)}</td><td style={s.td}>{n(r.dispensed)}</td><td style={s.td}>{n(r.sent_out)}</td>
                <td style={s.td}>{n(Number(r.expired) + Number(r.wasted))}</td><td style={{ ...s.td, color: miss ? C.danger : undefined, fontWeight: miss ? 800 : 400 }}>{miss || (Number(r.count_difference) > 0 ? `+${Number(r.count_difference)}` : '–')}</td><td style={{ ...s.td, fontWeight: 800 }}>{Number(r.closing)}</td>
              </tr>,
              open === k && <tr key={`${k}-m`}><td colSpan={10} style={{ ...s.td, background: C.primaryL }}>
                {used.map((m) => <div key={m.id} style={{ padding: '3px 0' }}>{hm(m.created_at)} · <b>{MOVE_LABEL[m.kind]} {Number(m.quantity)}</b>{[m.who, m.performed_by_name && `by ${m.performed_by_name}`, m.ordered_by && `ordered by ${m.ordered_by}`, m.batches?.map((b) => b.batch_number).filter(Boolean).join(', '), m.reference, m.reason].filter(Boolean).map((x) => ` · ${x}`).join('')}</div>)}
                {!used.length && <span style={s.sub}>No movements in these dates.</span>}</td></tr>,
            ]
          })}</tbody>
        </table>
        {!shown.length && <div style={s.sub}>{loading ? 'Loading…' : 'No stock moved in these dates.'}</div>}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ places
export function PlacesTab({ hospitalId, places, wards, meds = [], myName, setErr, reload }) {
  const [f, setF] = useState({ name: '', kind: 'department', departments: [] })
  const [closed, setClosed] = useState([])
  const [departments, setDepartments] = useState([])
  const [staff, setStaff] = useState([])
  const [busy, setBusy] = useState('')
  const [report, setReport] = useState(null)   // { title, lines, missing }
  const loadStaff = useCallback(async () => {
    const { data } = await supabase.from('staff').select('*').eq('hospital_id', hospitalId).order('full_name')
    setStaff((data || []).filter((p) => /pharm/i.test(`${p.role || ''} ${p.job_title || ''} ${p.cadre || ''}`) && !['Terminated', 'Deceased', 'Rejected', 'Suspended'].includes(p.status)))
  }, [hospitalId])
  useEffect(() => { void loadStaff() }, [loadStaff])
  useEffect(() => { void (async () => {
    const [c, d] = await Promise.all([
      supabase.from('stock_locations').select('*').eq('hospital_id', hospitalId).eq('active', false).order('name'),
      fetchAll(() => supabase.from('departments').select('id, name').eq('hospital_id', hospitalId).order('name').order('id')),
    ])
    setClosed(c.data || []); setDepartments((d.data || []).map((x) => x.name).filter(Boolean))
  })() }, [hospitalId, places])
  const postedAt = (p) => staff.filter((x) => String(x.department || '').trim().toLowerCase() === p.name.toLowerCase())
  async function post(person, placeName) {
    setErr('')
    const { error } = await supabase.from('staff').update({ department: placeName }).eq('id', person.id)
    if (error) setErr(stockError(error)); else void loadStaff()
  }
  // The chief pharmacist pushes the standard list to every place at once, then fills them all from the main pharmacy
  async function listsForAll() {
    setErr(''); setReport(null); setBusy('lists')
    const lines = [], missing = new Set()
    for (const p of places) {
      const r = await addStandardList(hospitalId, p.name, meds)
      if (r.error) { setBusy(''); setErr(`${p.name}: ${stockError(r.error)}`); return }
      lines.push(`${p.name}: ${r.added} added (${r.label})`)
      r.missing.forEach((m) => missing.add(m))
    }
    setBusy(''); setReport({ title: 'Drug lists added', lines, missing: [...missing] })
  }
  // One click: every pharmacy, ward pharmacy and department this hospital needs, each with its drug list
  async function setUpHospital() {
    if (!window.confirm('Add the pharmacies for Outpatient, Emergency, Maternity, Paediatrics and Inpatient, one on every ward, CCC, TB and oncology pharmacies if you have those departments, and stock for Theatre, ICU, dialysis, imaging and other departments, each with its drug list?')) return
    setErr(''); setReport(null); setBusy('setup')
    const all = [...places, ...closed]
    const lines = [], missing = new Set()
    for (const p of setupPlan(wards, departments)) {
      const had = all.find((x) => x.name.toLowerCase() === p.name.toLowerCase())
      const { error } = had
        ? await supabase.from('stock_locations').update({ kind: p.kind, departments: p.departments, active: true }).eq('id', had.id)
        : await supabase.from('stock_locations').insert({ hospital_id: hospitalId, ...p })
      if (error) { setBusy(''); setErr(`${p.name}: ${stockError(error)}`); return }
      const r = await addStandardList(hospitalId, had?.name || p.name, meds)
      if (r.error) { setBusy(''); setErr(`${p.name}: ${stockError(r.error)}`); return }
      lines.push(`${had?.name || p.name}: ${r.added} drugs`)
      r.missing.forEach((m) => missing.add(m))
    }
    setBusy(''); reload()
    setReport({ title: `Set up: ${lines.length} places. Next: Fill up all places, then post a pharmacist to each pharmacy.`, lines, missing: [...missing] })
  }
  async function fillAll() {
    if (!window.confirm(`Send stock from ${MAIN} to all ${places.length} places, up to each drug list?`)) return
    setErr(''); setReport(null); setBusy('fill')
    const main = mainStockOf(meds), lines = [], short = new Set()
    for (const p of places) {
      const r = await fillFromMain(hospitalId, p.name, main, myName)
      if (r.error) { setBusy(''); setErr(`${p.name}: ${stockError(r.error)}`); return }
      lines.push(`${p.name}: ${r.sent ? `${r.sent} drugs sent` : 'full'}`)
      r.short.forEach((m) => short.add(m))
    }
    setBusy(''); setReport({ title: 'Sent. Each place confirms what arrived under Requests.', lines, missing: [], short: [...short] })
  }
  const serve = [...new Set(['Outpatient', 'Inpatient', 'Maternity', 'Paediatrics', 'Oncology', ...departments, ...wards])]
  const known = (w) => [...places, ...closed].some((p) => p.name.toLowerCase() === w.toLowerCase())
  const missingPharm = PHARMACY_PLACES.filter(([n, k]) => k === 'satellite' && !known(n)).map(([n]) => n)
  const missing = [...new Set([...PHARMACY_PLACES.filter(([, k]) => k === 'department').map(([n]) => n), ...departments, ...wards])].filter((w) => !known(w))
  async function add(name, kind = 'department', list = []) {
    setErr('')
    if (name.trim().length < 2) { setErr('Enter the name of the place.'); return }
    const { error } = await supabase.from('stock_locations').insert({ hospital_id: hospitalId, name: name.trim(), kind, departments: kind === 'satellite' ? list : [] })
    if (error) setErr(/duplicate/i.test(error.message) ? 'That place is already there.' : stockError(error)); else { setF({ name: '', kind: 'department', departments: [] }); reload() }
  }
  async function change(p, patch) {
    setErr('')
    const { error } = await supabase.from('stock_locations').update(patch).eq('id', p.id)
    if (error) setErr(stockError(error)); else reload()
  }
  const picks = (list, onChange) => <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>{serve.map((d) => { const on = list.includes(d); return <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? list.filter((x) => x !== d) : [...list, d])} style={{ ...ghost, ...(on ? { background: C.primaryL, color: C.primary, borderColor: C.primary } : {}) }}>{d}</button> })}</div>
  return (
    <div>
      {<div style={{ ...s.card, marginBottom: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ flex: '1 1 240px' }}><b>Pharmacies and drugs for this hospital</b><div style={s.sub}>Each place gets the standard list for its kind (emergency, ICU, maternity, theatre, wards…). Change it later under Stock → Drug list.</div></span>
        <button type="button" style={{ ...s.btn, ...s.pri }} disabled={!!busy} onClick={setUpHospital}>{busy === 'setup' ? 'Setting up…' : 'Set up this hospital'}</button>
        {places.length > 0 && <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={!!busy} onClick={listsForAll}>{busy === 'lists' ? 'Adding…' : 'Add standard lists'}</button>}
        {places.length > 0 && <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={!!busy} onClick={fillAll}>{busy === 'fill' ? 'Sending…' : 'Fill up all places'}</button>}
        {report && <div role="status" style={{ ...s.ok, flex: '1 1 100%', marginBottom: 0 }}>{report.title}
          <div style={{ fontWeight: 400, marginTop: 4 }}>{report.lines.join(' · ')}</div>
          {report.missing?.length > 0 && <div style={{ fontWeight: 400, color: C.sub, marginTop: 4 }}>Not in Drug Inventory yet ({report.missing.length}): {report.missing.slice(0, 12).join(', ')}{report.missing.length > 12 ? '…' : ''}</div>}
          {report.short?.length > 0 && <div style={{ fontWeight: 400, color: C.sub, marginTop: 4 }}>{MAIN} ran short of: {report.short.slice(0, 12).join(', ')}{report.short.length > 12 ? '…' : ''}</div>}
        </div>}
      </div>}
      <div style={{ ...s.card, marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
          <div style={{ flex: '0 1 240px' }}><label style={s.label} htmlFor="pl-name">New place</label><input id="pl-name" style={s.input} placeholder="e.g. Maternity pharmacy" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div style={{ flex: '0 1 240px' }}><label style={s.label} htmlFor="pl-kind">Type</label><select id="pl-kind" style={s.input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="department">Department (gives to patients)</option><option value="satellite">Pharmacy (dispenses prescriptions)</option></select></div>
          <button type="button" style={{ ...s.btn, ...s.pri }} onClick={() => add(f.name, f.kind, f.departments)}>Add</button>
        </div>
        {f.kind === 'satellite' && <div style={{ marginTop: 10 }}><div style={s.label}>Serves (none = everyone)</div>{picks(f.departments, (departmentsNext) => setF({ ...f, departments: departmentsNext }))}</div>}
        {missingPharm.length > 0 && <div style={{ marginTop: 10, display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}><span style={{ ...s.sub, minWidth: 92 }}>Pharmacies:</span>{missingPharm.map((w) => <button key={w} type="button" style={ghost} onClick={() => add(w, 'satellite')}>+ {w}</button>)}</div>}
        {missing.length > 0 && <div style={{ marginTop: 8, display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}><span style={{ ...s.sub, minWidth: 92 }}>Departments:</span>{missing.slice(0, 30).map((w) => <button key={w} type="button" style={ghost} onClick={() => add(w)}>+ {w}</button>)}</div>}
      </div>
      <div style={s.card}>
        <div style={{ ...row, borderTop: 'none' }}><span style={{ flex: 1 }}><b>{MAIN}</b><div style={s.sub}>Buys from suppliers and supplies every place below</div></span><Chip tone="green">Main</Chip></div>
        {[...places, ...closed].map((p) => (
          <div key={p.id} style={row}>
            <span style={{ flex: '1 1 160px', opacity: p.active ? 1 : 0.6 }}><b>{p.name}</b>{p.active && <div style={s.sub}>{(PHARMACY_LISTS[listKeyFor(p.name)] || {}).label} list</div>}</span>
            {p.active && p.kind === 'satellite' && <span style={{ flex: '2 1 240px', display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              {postedAt(p).map((x) => <span key={x.id} style={{ ...ghost, display: 'inline-flex', gap: 6, alignItems: 'center', cursor: 'default' }}>{x.full_name}<button type="button" aria-label={`Take ${x.full_name} off ${p.name}`} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: C.sub }} onClick={() => post(x, 'Pharmacy')}>✕</button></span>)}
              <select aria-label={`Post a pharmacist to ${p.name}`} style={{ ...s.input, width: 170, padding: '5px 6px' }} value="" onChange={(e) => { const x = staff.find((y) => y.id === e.target.value); if (x) void post(x, p.name) }}>
                <option value="">{postedAt(p).length ? '+ Pharmacist' : 'Post a pharmacist…'}</option>
                {staff.filter((x) => !postedAt(p).includes(x)).map((x) => <option key={x.id} value={x.id}>{x.full_name}{x.department ? ` (${x.department})` : ''}</option>)}
              </select>
            </span>}
            {p.active && <select aria-label={`Type of ${p.name}`} style={{ ...s.input, width: 130, padding: '5px 6px' }} value={p.kind} onChange={(e) => change(p, { kind: e.target.value })}><option value="satellite">Pharmacy</option><option value="department">Department</option></select>}
            {p.kind === 'satellite' && p.active && <details style={{ flex: '2 1 260px' }}><summary style={{ ...s.sub, cursor: 'pointer' }}>Serves: {p.departments?.join(', ') || 'everyone'}</summary><div style={{ marginTop: 6 }}>{picks(p.departments || [], (next) => change(p, { departments: next }))}</div></details>}
            {!p.active && <Chip tone="gray">Removed</Chip>}
            <button type="button" title={p.active ? 'Its records are kept for audit' : ''} style={ghost} onClick={() => { if (!p.active || window.confirm(`Remove ${p.name}? Its records are kept.`)) void change(p, { active: !p.active }) }}>{p.active ? 'Remove' : 'Open again'}</button>
          </div>
        ))}
      </div>
    </div>
  )
}
