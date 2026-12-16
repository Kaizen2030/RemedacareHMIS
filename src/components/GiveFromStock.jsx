// Give a medicine from the stock kept in a ward, emergency, theatre… Treatment first: the stock drops now and the charge
// goes on the patient's unpaid bill by itself. Used in Department stock and in the Emergency record.
import { useEffect, useMemo, useState } from 'react'
import supabase from '../supabase'
import PatientSearch from './PatientSearch'
import DrugPhoto from './DrugPhoto'
import { C, s } from '../screens/ncd/ui'
import { stockError } from '../utils/departmentStock'

const PLACE_KEY = 'remedacare.stock.place'
export const readPlace = () => { try { return localStorage.getItem(PLACE_KEY) || '' } catch { return '' } }
export const savePlace = (v) => { try { localStorage.setItem(PLACE_KEY, v) } catch { /* private mode */ } }

/** One line saying what happened, for the green bar. */
export function givenMessage(drug, qty, r = {}) {
  const bill = r.billing === 'billed' ? `Added to bill ${r.invoice_no} (KES ${Number(r.amount || 0).toLocaleString('en-KE')}).`
    : r.billing === 'no_patient' ? 'Link the patient under To finish, then it is billed.'
      : r.billing === 'no_price' ? 'Not billed: this drug has no selling price.' : 'Not charged to the patient.'
  return `${drug} × ${qty} given. ${bill}${r.order_status === 'pending' ? ' Waiting for the doctor to sign.' : ''}`
}

export default function GiveFromStock({ hospitalId, row = null, patient: givenPatient = null, visitId = null, unknownLabel = '', myName = '', defaultPlace = '', onDone, onCancel }) {
  const [rows, setRows] = useState([])
  const [photos, setPhotos] = useState({})
  const [place, setPlace] = useState('')
  const [pick, setPick] = useState(row?.id || '')
  const [qty, setQty] = useState('1')
  const [patient, setPatient] = useState(givenPatient)
  const [label, setLabel] = useState(unknownLabel)
  const [orderedBy, setOrderedBy] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (row || !hospitalId) return undefined
    let live = true
    void (async () => {
      const { data, error } = await supabase.from('ward_stock').select('id, ward, drug_name, quantity, inventory_id').eq('hospital_id', hospitalId).gt('quantity', 0).order('drug_name')
      if (!live) return
      if (error) { setErr(stockError(error)); return }
      setRows(data || [])
      const places = [...new Set((data || []).map((r) => r.ward))]
      setPlace((p) => p || [defaultPlace, readPlace()].map((w) => places.find((x) => x.toLowerCase() === String(w).toLowerCase())).find(Boolean) || places[0] || '')
      const ids = [...new Set((data || []).map((r) => r.inventory_id))]
      if (ids.length) {
        const p = await supabase.from('pharmacy_inventory').select('id, drug_name, image_url').eq('hospital_id', hospitalId).in('id', ids.slice(0, 300))
        if (live) setPhotos(Object.fromEntries((p.data || []).map((i) => [i.id, i])))
      }
    })()
    return () => { live = false }
  }, [hospitalId, row, defaultPlace, tick])

  const places = useMemo(() => [...new Set(rows.map((r) => r.ward))].sort(), [rows])
  const here = rows.filter((r) => r.ward === place)
  const item = row || here.find((r) => r.id === pick) || null

  async function give() {
    setErr(''); setMsg('')
    if (!item) { setErr('Choose the medicine.'); return }
    if (!(Number(qty) > 0)) { setErr('Enter the quantity.'); return }
    if (Number(qty) > Number(item.quantity)) { setErr(`Only ${Number(item.quantity)} here.`); return }
    if (!patient && !label.trim()) { setErr('Choose the patient, or describe the unknown patient.'); return }
    setBusy(true)
    const { data, error } = await supabase.rpc('dept_give', {
      p_stock: item.id, p_qty: Number(qty), p_patient: patient?.id || null, p_visit: patient && patient.id === givenPatient?.id ? visitId || null : null,
      p_patient_label: patient ? null : label.trim(), p_ordered_by: orderedBy.trim() || null, p_note: note.trim() || null, p_name: myName || null,
    })
    setBusy(false)
    if (error) { setErr(stockError(error)); return }
    const text = givenMessage(item.drug_name, qty, data || {})
    if (!row) { savePlace(place); setMsg(text); setPick(''); setQty('1'); setNote(''); setTick((t) => t + 1) }
    onDone?.(text)
  }

  if (!row && !rows.length) return <div style={s.sub}>{err || 'No department has stock yet. The pharmacy sends it from Drug stock & controlled drugs.'}</div>
  return (
    <div>
      {err && <div role="alert" style={s.err}>{err}</div>}
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      <div style={s.grid(170)}>
        {!row && <div><label style={s.label} htmlFor="gs-place">Taken from</label><select id="gs-place" style={s.input} value={place} onChange={(e) => { setPlace(e.target.value); setPick('') }}>{places.map((p) => <option key={p}>{p}</option>)}</select></div>}
        {!row && <div><label style={s.label} htmlFor="gs-drug">Medicine</label>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {item && <DrugPhoto item={photos[item.inventory_id]} name={item.drug_name} size={34} />}
            <select id="gs-drug" style={s.input} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose…</option>{here.map((r) => <option key={r.id} value={r.id}>{r.drug_name} ({Number(r.quantity)} left)</option>)}</select>
          </div></div>}
        <div><label style={s.label} htmlFor="gs-qty">Quantity</label><input id="gs-qty" type="number" min="0" style={s.input} value={qty} onChange={(e) => setQty(e.target.value)} /></div>
        {givenPatient ? null : <div><label style={s.label} htmlFor="gs-patient">Patient</label><PatientSearch id="gs-patient" hospitalId={hospitalId} inputStyle={s.input} value={patient} onPick={setPatient} /></div>}
        {!patient && <div><label style={s.label} htmlFor="gs-unknown">Or unknown patient</label><input id="gs-unknown" style={s.input} placeholder="Unknown male, ~30 y" value={label} onChange={(e) => setLabel(e.target.value)} /></div>}
        <div><label style={s.label} htmlFor="gs-by">Ordered by</label><input id="gs-by" style={s.input} placeholder="Doctor, if told by mouth" value={orderedBy} onChange={(e) => setOrderedBy(e.target.value)} /></div>
        <div><label style={s.label} htmlFor="gs-note">Dose / note</label><input id="gs-note" style={s.input} placeholder="1 mg IM stat" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8, color: C.sub }}>
        {onCancel && <button type="button" style={{ ...s.btn, ...s.ghost }} onClick={onCancel}>Cancel</button>}
        <button type="button" style={{ ...s.btn, ...s.pri }} disabled={busy} onClick={give}>{busy ? 'Saving…' : 'Give'}</button>
      </div>
    </div>
  )
}
