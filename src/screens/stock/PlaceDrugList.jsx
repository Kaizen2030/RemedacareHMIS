// What a sub-pharmacy or department keeps: the chief pharmacist picks the drugs and how many of each (its level),
// from a standard list for that kind of unit or one by one, and fills the place up from the main pharmacy.
// Stock only moves through stock_send, so the place still confirms what arrived.
import { useState } from 'react'
import supabase from '../../supabase'
import { matchesDrugSearch } from '../../utils/pharmacy'
import { MAIN, stockError } from '../../utils/departmentStock'
import { PHARMACY_LISTS, fillLines, listKeyFor, matchList } from '../../data/pharmacyLists'
import { C, s } from '../ncd/ui'

/** Put a standard list on a place: new drugs are added at their level, drugs already there keep their own level. */
export async function addStandardList(hospitalId, place, meds, key = listKeyFor(place)) {
  const list = PHARMACY_LISTS[key] || PHARMACY_LISTS.ward
  const { data: rows, error } = await supabase.from('ward_stock').select('id, inventory_id, par_level, active').eq('hospital_id', hospitalId).eq('ward', place)
  if (error) return { error }
  const { found, missing } = matchList(list.items, meds)
  const have = new Map((rows || []).map((r) => [r.inventory_id, r]))
  const add = found.filter(({ item }) => !have.has(item.id)).map(({ line, item }) => ({ hospital_id: hospitalId, ward: place, inventory_id: item.id, par_level: line.keep }))
  const back = found.filter(({ item }) => { const r = have.get(item.id); return r && (r.active === false || !(Number(r.par_level) > 0)) })
  if (add.length) {
    const { error: e } = await supabase.from('ward_stock').insert(add)
    if (e) return { error: e }
  }
  for (const { line, item } of back) {
    const { error: e } = await supabase.from('ward_stock').update({ par_level: line.keep, active: true }).eq('id', have.get(item.id).id)
    if (e) return { error: e }
  }
  return { added: add.length + back.length, kept: found.length - add.length - back.length, missing: missing.map((l) => l.name), label: list.label }
}

/** Send what is missing up to each level, as far as the main pharmacy has it. `main` = { inventory_id: qty }, reduced as it sends. */
export async function fillFromMain(hospitalId, place, main, myName) {
  const { data: rows, error } = await supabase.from('ward_stock').select('inventory_id, drug_name, par_level, quantity, active').eq('hospital_id', hospitalId).eq('ward', place)
  if (error) return { error }
  const { send, short } = fillLines(rows || [], main)
  if (!send.length) return { sent: 0, short }
  const { error: e } = await supabase.rpc('stock_send', {
    p_hospital: hospitalId, p_from: MAIN, p_to: place, p_lines: send.map(({ inventory_id, quantity }) => ({ inventory_id, quantity })), p_note: 'Filled up to the drug list', p_name: myName || null,
  })
  if (e) return { error: e }
  for (const l of send) main[l.inventory_id] = Number(main[l.inventory_id] || 0) - l.quantity
  return { sent: send.length, short }
}

export const mainStockOf = (meds) => Object.fromEntries(meds.map((m) => [m.id, Number(m.quantity_in_stock || 0)]))

const few = (names, n = 6) => (names.length > n ? `${names.slice(0, n).join(', ')} and ${names.length - n} more` : names.join(', '))

export default function PlaceDrugList({ hospitalId, place, meds, myName, onDone, onClose, setErr }) {
  const [key, setKey] = useState(() => listKeyFor(place))
  const [q, setQ] = useState('')
  const [pick, setPick] = useState(null)
  const [keep, setKeep] = useState('')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(null)   // { text, missing }
  const found = !pick && q.trim().length >= 2 ? meds.filter((m) => matchesDrugSearch(q, m)).slice(0, 8) : []

  async function loadList() {
    setErr(''); setBusy('list'); setNote(null)
    const r = await addStandardList(hospitalId, place, meds, key)
    setBusy('')
    if (r.error) { setErr(stockError(r.error)); return }
    setNote({ text: `${r.label} list: ${r.added} drug${r.added === 1 ? '' : 's'} added to ${place}${r.kept ? `, ${r.kept} already there` : ''}.`, missing: r.missing })
    onDone('')
  }
  async function addOne() {
    setErr('')
    if (!pick || !(Number(keep) > 0)) { setErr('Choose the drug and how many to keep.'); return }
    setBusy('one')
    const { data: had } = await supabase.from('ward_stock').select('id').eq('hospital_id', hospitalId).eq('ward', place).eq('inventory_id', pick.id).maybeSingle()
    const { error } = had
      ? await supabase.from('ward_stock').update({ par_level: Number(keep), active: true }).eq('id', had.id)
      : await supabase.from('ward_stock').insert({ hospital_id: hospitalId, ward: place, inventory_id: pick.id, par_level: Number(keep) })
    setBusy('')
    if (error) { setErr(stockError(error)); return }
    setNote({ text: `${pick.drug_name}: ${place} keeps ${Number(keep)}.`, missing: [] })
    setPick(null); setQ(''); setKeep('')
    onDone('')
  }
  async function fill() {
    setErr(''); setBusy('fill'); setNote(null)
    const r = await fillFromMain(hospitalId, place, mainStockOf(meds), myName)
    setBusy('')
    if (r.error) { setErr(stockError(r.error)); return }
    const text = r.sent ? `Sent ${r.sent} drug${r.sent === 1 ? '' : 's'} from ${MAIN} to ${place}. Someone at ${place} confirms they arrived (Requests).` : `${place} is full: nothing to send.`
    setNote({ text, missing: [], short: r.short })
    onDone('')
  }

  return (
    <div style={{ ...s.card, marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <h2 style={{ ...s.h2, margin: 0 }}>Drug list: {place}</h2>
        <button type="button" style={{ ...s.btn, ...s.ghost, padding: '5px 10px' }} onClick={onClose}>Close</button>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
        <div style={{ flex: '0 1 240px' }}><label style={s.label} htmlFor="dl-list">Standard list</label>
          <select id="dl-list" style={s.input} value={key} onChange={(e) => setKey(e.target.value)}>{Object.entries(PHARMACY_LISTS).map(([k, l]) => <option key={k} value={k}>{l.label} ({l.items.length})</option>)}</select></div>
        <button type="button" style={{ ...s.btn, ...s.pri }} disabled={!!busy} onClick={loadList}>{busy === 'list' ? 'Adding…' : 'Add this list'}</button>
        <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={!!busy} onClick={fill}>{busy === 'fill' ? 'Sending…' : `Fill up from ${MAIN}`}</button>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', marginTop: 10 }}>
        <div style={{ flex: '1 1 240px', position: 'relative' }}><label style={s.label} htmlFor="dl-drug">Add one drug</label>
          <input id="dl-drug" autoComplete="off" style={s.input} placeholder="Type the name" value={pick ? pick.drug_name : q} onChange={(e) => { setPick(null); setQ(e.target.value) }} />
          {found.length > 0 && <div role="listbox" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 30, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, boxShadow: '0 12px 24px rgba(15,23,42,.12)' }}>
            {found.map((m) => <button key={m.id} type="button" role="option" aria-selected="false" onClick={() => setPick(m)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '6px 10px', border: 'none', background: 'none', color: C.text, cursor: 'pointer', fontSize: 13 }}>{m.drug_name}</button>)}
          </div>}
        </div>
        <div style={{ flex: '0 1 110px' }}><label style={s.label} htmlFor="dl-keep">Keep</label><input id="dl-keep" type="number" min="1" style={s.input} value={keep} onChange={(e) => setKeep(e.target.value)} /></div>
        <button type="button" style={{ ...s.btn, ...s.ghost }} disabled={!!busy} onClick={addOne}>Add</button>
      </div>
      {note && <div role="status" style={{ ...s.ok, marginTop: 10, marginBottom: 0 }}>{note.text}
        {note.missing?.length > 0 && <div style={{ fontWeight: 400, color: C.sub, marginTop: 4 }}>Not in Drug Inventory yet ({note.missing.length}), buy or add them first: {few(note.missing)}</div>}
        {note.short?.length > 0 && <div style={{ fontWeight: 400, color: C.sub, marginTop: 4 }}>{MAIN} is short of: {few(note.short)}</div>}
      </div>}
    </div>
  )
}
