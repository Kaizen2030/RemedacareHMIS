// Medication administration record for one admitted patient: the next 24 h of scheduled doses
// (generated from the prescriptions), due / overdue alerts, give / hold / refuse with reason,
// PRN doses on demand, and corrections ("entered in error") that keep the history.
import { useCallback, useEffect, useMemo, useState } from 'react'
import supabase from '../../supabase'
import { performSyncableAction } from '../../utils/offlineSync'
import { resolveDrug } from '../../utils/pharmacy'
import { stockError } from '../../utils/departmentStock'

const STATUS = {
  due: ['Due', '#175CD3', '#EFF8FF'], overdue: ['Overdue', '#B42318', '#FEF3F2'], given: ['Given', '#027A48', '#ECFDF3'],
  held: ['Held', '#B54708', '#FFFAEB'], refused: ['Refused', '#B54708', '#FFFAEB'], not_available: ['Not available', '#B54708', '#FFFAEB'],
  missed: ['Missed', '#B42318', '#FEF3F2'], entered_in_error: ['In error', '#667085', '#F2F4F7'],
}
const time = (iso) => new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Nairobi' })
const day = (iso) => new Date(iso).toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Nairobi' })
const CONTROLLED = /(morphine|pethidine|fentanyl|diazepam|midazolam|lorazepam|ketamine|insulin|potassium chloride|heparin)/i

export function effectiveStatus(dose, now = Date.now()) {
  if (dose.status === 'due' && new Date(dose.scheduled_at).getTime() < now - 60 * 60000) return 'overdue'
  return dose.status
}

/** Where this dose comes from: the pack the pharmacy dispensed for the patient, or the ward's own stock (counted and billed). */
function StockPick({ rows, drug, value, qty, onChange, input }) {
  const match = resolveDrug(drug, rows).item
  const first = String(drug || '').toLowerCase().split(/\s+/)[0]
  const options = match ? [match] : rows.filter((r) => r.drug_name.toLowerCase().includes(first))
  if (!options.length) return null
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
      <label style={{ fontSize: 11, color: '#475467', flex: '1 1 200px' }}>Taken from
        <select style={input} value={value} onChange={(e) => onChange(e.target.value, qty)}>
          <option value="">Patient&apos;s own pack (pharmacy)</option>
          {options.map((r) => <option key={r.id} value={r.id}>Ward stock: {r.drug_name} ({Number(r.quantity)} left)</option>)}
        </select>
      </label>
      {value && <label style={{ fontSize: 11, color: '#475467', width: 90 }}>Quantity<input type="number" min="0" style={input} value={qty} onChange={(e) => onChange(value, e.target.value)} /></label>}
    </div>
  )
}

export default function WardMar({ hospitalId, visitId, patientId, prescriptions = [], wardName = '', styles = {} }) {
  const [doses, setDoses] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [action, setAction] = useState(null) // { dose, status, reason, witness, notes }
  const [prn, setPrn] = useState({ rxId: '', witness: '', notes: '' })
  const [stock, setStock] = useState([])
  const [take, setTake] = useState({ id: '', qty: '1' })
  const [given, setGiven] = useState([])       // every dose given this stay
  const [fromStock, setFromStock] = useState([]) // drugs given straight from department stock (emergency, theatre...)

  const loadStock = useCallback(async () => {
    if (!wardName) return
    const { data } = await supabase.from('ward_stock').select('id, drug_name, quantity').eq('hospital_id', hospitalId).ilike('ward', wardName.replace(/[%_\\]/g, '\\$&')).gt('quantity', 0)
    setStock(data || [])
  }, [hospitalId, wardName])
  useEffect(() => { void loadStock() }, [loadStock])
  // A drug the pharmacy has not released yet most likely comes off the ward shelf.
  const suggestTake = (drug, rxId) => {
    const rx = prescriptions.find((r) => String(r.id) === String(rxId))
    const match = rx && rx.status !== 'Released' ? resolveDrug(drug, stock).item : null
    setTake({ id: match?.id || '', qty: '1' })
  }
  const takeProblem = () => { const line = stock.find((r) => r.id === take.id); return !line || (Number(take.qty) > 0 && Number(take.qty) <= Number(line.quantity)) ? '' : `Enter a quantity up to ${Number(line.quantity)}.` }
  async function takeFromStock(rxId, note) {
    if (!take.id) return ''
    const rx = prescriptions.find((r) => String(r.id) === String(rxId))
    const { error: e } = await supabase.rpc('dept_give', { p_stock: take.id, p_qty: Number(take.qty), p_patient: patientId, p_visit: visitId, p_ordered_by: rx?.prescribed_by || null, p_prescription: rxId ? String(rxId) : null, p_note: note || null })
    setTake({ id: '', qty: '1' }); void loadStock()
    return e ? `The dose is signed, but the ward stock was not updated: ${stockError(e)}` : ''
  }

  const load = useCallback(async () => {
    if (!visitId) return
    setError('')
    const gen = await supabase.rpc('mar_generate', { p_visit: visitId, p_hours: 24 })
    if (gen.error && !/does not exist|schema cache/i.test(gen.error.message)) setError(gen.error.message)
    if (gen.error && /does not exist|schema cache/i.test(gen.error.message)) { setError('The medication chart is not installed yet. Run docs/sql/09_ward_mar.sql in Supabase.'); return }
    const { data, error: e } = await supabase.from('mar_doses').select('*').eq('visit_id', visitId)
      .gte('scheduled_at', new Date(Date.now() - 24 * 3600e3).toISOString()).order('scheduled_at')
    if (e) setError(e.message)
    setDoses(data || [])
    const [g, w] = await Promise.all([
      supabase.from('mar_doses').select('prescription_id, drug_name, administered_at, administered_by_name, status').eq('visit_id', visitId).eq('status', 'given').order('administered_at', { ascending: false }).limit(300),
      supabase.from('ward_stock_moves').select('id, quantity, created_at, performed_by_name, reversed_by, ward_stock_id, ward_stock(drug_name, ward)').eq('visit_id', visitId).eq('kind', 'use').order('created_at', { ascending: false }).limit(100),
    ])
    setGiven(g.data || [])
    setFromStock((w.data || []).filter((m) => !m.reversed_by))
  }, [visitId])
  useEffect(() => { void load() }, [load])

  // given when needed: PRN, and orders with no timed doses on the chart (stat, once, drips, infusions)
  const prnRx = useMemo(() => prescriptions.filter((rx) => !['Rejected', 'Cancelled', 'Stopped', 'Draft'].includes(rx.status)
    && (isPrn(rx) || !doses.some((d) => String(d.prescription_id) === String(rx.id)))), [prescriptions, doses])
  const counts = useMemo(() => doses.reduce((acc, d) => { const st = effectiveStatus(d); acc[st] = (acc[st] || 0) + 1; return acc }, {}), [doses])

  async function sign() {
    const a = action
    if (['held', 'refused', 'not_available', 'entered_in_error'].includes(a.status) && !a.reason.trim()) { setError('Give a reason.'); return }
    if (a.status === 'given' && CONTROLLED.test(a.dose.drug_name) && !a.witness.trim()) { setError('A second nurse must witness this drug — enter their name.'); return }
    if (a.status === 'given' && takeProblem()) { setError(takeProblem()); return }
    setBusy(true); setError('')
    // Works offline: queued with the real time of administration, and held for review if another nurse
    // documented this dose on another device meanwhile (status no longer what this nurse saw).
    const { error: e, offlineQueued } = await performSyncableAction(supabase, {
      table: 'mar_doses', operation: 'update', where: { column: 'id', value: a.dose.id }, base: { status: a.dose.status },
      label: `${a.dose.drug_name} ${a.dose.dose || ''} — ${STATUS[a.status]?.[0] || a.status}`,
      payload: { status: a.status, reason: a.reason.trim() || null, witness: a.witness.trim() || null, notes: a.notes.trim() || null,
        ...(a.status !== 'entered_in_error' ? { administered_at: new Date().toISOString() } : {}) },
    })
    setBusy(false)
    if (e) { setError(e.message); return }
    setAction(null)
    if (offlineQueued) {
      setDoses((list) => list.map((d) => (d.id === a.dose.id ? { ...d, status: a.status, reason: a.reason.trim() || null, administered_by_name: 'saved on this device — waiting to sync' } : d)))
      if (a.status === 'given' && take.id) setError('Offline: the dose is saved. Record the ward stock used when the connection returns.')
      return
    }
    const stockProblem = a.status === 'given' ? await takeFromStock(a.dose.prescription_id, a.notes.trim()) : ''
    await load()
    if (stockProblem) setError(stockProblem)
  }
  async function givePrn() {
    const rx = prnRx.find((r) => String(r.id) === String(prn.rxId))
    if (!rx) return
    if (CONTROLLED.test(rx.drug_name) && !prn.witness.trim()) { setError('A second nurse must witness this drug — enter their name.'); return }
    if (takeProblem()) { setError(takeProblem()); return }
    setBusy(true); setError('')
    const now = new Date().toISOString()
    const { error: e, offlineQueued } = await performSyncableAction(supabase, { table: 'mar_doses', operation: 'insert', label: `${rx.drug_name} ${isPrn(rx) ? 'PRN' : 'dose'} — given`,
      payload: { hospital_id: hospitalId, visit_id: visitId, patient_id: patientId, prescription_id: String(rx.id), drug_name: rx.drug_name,
        dose: rx.dosage || null, route: rx.route || null, prn: isPrn(rx), scheduled_at: now, administered_at: now, status: 'given', witness: prn.witness.trim() || null, notes: prn.notes.trim() || null } })
    setBusy(false)
    if (e) { setError(e.message); return }
    setPrn({ rxId: '', witness: '', notes: '' })
    if (offlineQueued) { setError('Offline: the PRN dose is saved on this device and will sync when the connection returns.'); return }
    const stockProblem = await takeFromStock(rx.id, prn.notes.trim())
    await load()
    if (stockProblem) setError(stockProblem)
  }

  const btn = (bg, fg) => ({ padding: '4px 9px', borderRadius: 7, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 11, background: bg, color: fg })
  const input = styles.input || { width: '100%', boxSizing: 'border-box', padding: '7px 9px', border: '1px solid #D0D5DD', borderRadius: 7, fontSize: 12 }
  return (
    <section aria-label="Medication administration record">
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {Object.entries(counts).map(([k, n]) => { const [l, fg, bg] = STATUS[k] || [k, '#475467', '#F2F4F7']; return <span key={k} style={{ background: bg, color: fg, borderRadius: 99, padding: '2px 9px', fontSize: 11, fontWeight: 800 }}>{l}: {n}</span> })}
        <button type="button" style={btn('#F2F4F7', '#344054')} onClick={load}>Refresh</button>
      </div>
      {error && <div role="alert" style={{ background: '#FEF3F2', color: '#B42318', borderRadius: 8, padding: '8px 10px', fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {doses.length === 0 && !error && <div style={{ color: '#667085', fontSize: 12 }}>No scheduled doses. Prescriptions with a frequency (e.g. TDS, 8 hourly) appear here automatically; PRN drugs are given below.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {doses.map((d) => {
          const st = effectiveStatus(d)
          const [label, fg, bg] = STATUS[st] || STATUS.due
          return (
            <div key={d.id} style={{ display: 'grid', gridTemplateColumns: '78px minmax(0,1fr) auto', gap: 8, alignItems: 'center', border: '1px solid #EAECF0', borderLeft: `4px solid ${fg}`, borderRadius: 8, padding: '7px 9px', opacity: st === 'entered_in_error' ? 0.6 : 1 }}>
              <div style={{ fontSize: 12 }}><strong>{time(d.scheduled_at)}</strong><div style={{ color: '#667085', fontSize: 10 }}>{day(d.scheduled_at)}</div></div>
              <div style={{ minWidth: 0, fontSize: 12 }}>
                <strong>{d.drug_name}</strong> {d.dose || ''} {d.route || ''}{d.prn ? ' · PRN' : ''}
                <div style={{ color: '#667085', fontSize: 11 }}>
                  <span style={{ background: bg, color: fg, borderRadius: 99, padding: '1px 7px', fontWeight: 800, marginRight: 6 }}>{label}</span>
                  {d.administered_by_name ? `${d.administered_by_name} ${d.administered_at ? time(d.administered_at) : ''}` : ''}{d.witness ? ` · witness ${d.witness}` : ''}{d.reason ? ` · ${d.reason}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {['due', 'missed'].includes(d.status) && <>
                  <button type="button" style={btn('#039855', '#fff')} onClick={() => { suggestTake(d.drug_name, d.prescription_id); setPrn({ rxId: '', witness: '', notes: '' }); setAction({ dose: d, status: 'given', reason: d.status === 'missed' ? 'Given late' : '', witness: '', notes: '' }) }}>Give</button>
                  <button type="button" style={btn('#FFFAEB', '#B54708')} onClick={() => setAction({ dose: d, status: 'held', reason: '', witness: '', notes: '' })}>Hold</button>
                  <button type="button" style={btn('#FFFAEB', '#B54708')} onClick={() => setAction({ dose: d, status: 'refused', reason: '', witness: '', notes: '' })}>Refused</button>
                  <button type="button" style={btn('#F2F4F7', '#344054')} onClick={() => setAction({ dose: d, status: 'not_available', reason: '', witness: '', notes: '' })}>Not available</button>
                </>}
                {['given', 'held', 'refused', 'not_available'].includes(d.status) && <button type="button" style={btn('#F2F4F7', '#667085')} onClick={() => setAction({ dose: d, status: 'entered_in_error', reason: '', witness: '', notes: '' })}>Correct</button>}
              </div>
            </div>
          )
        })}
      </div>

      {action && (
        <div style={{ border: '1px solid #D0D5DD', borderRadius: 10, padding: 10, marginTop: 10, background: '#F9FAFB' }}>
          <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>{STATUS[action.status]?.[0] || action.status}: {action.dose.drug_name} {action.dose.dose || ''} at {time(action.dose.scheduled_at)}</div>
          {action.status !== 'given' || action.reason ? (
            <label style={{ display: 'block', fontSize: 11, color: '#475467' }}>Reason
              <input style={input} value={action.reason} onChange={(e) => setAction((x) => ({ ...x, reason: e.target.value }))} placeholder={action.status === 'entered_in_error' ? 'What was wrong' : 'e.g. BP 90/60, nil by mouth, patient asleep'} />
            </label>
          ) : null}
          {action.status === 'given' && CONTROLLED.test(action.dose.drug_name) && (
            <label style={{ display: 'block', fontSize: 11, color: '#475467', marginTop: 6 }}>Witness (second nurse)
              <input style={input} value={action.witness} onChange={(e) => setAction((x) => ({ ...x, witness: e.target.value }))} />
            </label>
          )}
          {action.status === 'given' && <StockPick rows={stock} drug={action.dose.drug_name} value={take.id} qty={take.qty} input={input} onChange={(id, qty) => setTake({ id, qty })} />}
          {action.status === 'entered_in_error' && stock.length > 0 && <div style={{ fontSize: 11, color: '#B54708', marginTop: 6 }}>If it came from ward stock, also undo it in Drug stock.</div>}
          <label style={{ display: 'block', fontSize: 11, color: '#475467', marginTop: 6 }}>Note
            <input style={input} value={action.notes} onChange={(e) => setAction((x) => ({ ...x, notes: e.target.value }))} />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 8 }}>
            <button type="button" style={btn('#F2F4F7', '#344054')} onClick={() => setAction(null)}>Cancel</button>
            <button type="button" style={btn('#0F6E56', '#fff')} disabled={busy} onClick={sign}>{busy ? 'Saving…' : 'Sign'}</button>
          </div>
        </div>
      )}

      {prnRx.length > 0 && (
        <div style={{ borderTop: '1px solid #EAECF0', marginTop: 12, paddingTop: 10 }}>
          <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Give now (PRN, stat, drip or infusion)</div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: 6, alignItems: 'end' }}>
            <select aria-label="PRN drug" style={input} value={prn.rxId} onChange={(e) => { const rxId = e.target.value; setAction(null); suggestTake(prnRx.find((r) => String(r.id) === rxId)?.drug_name, rxId); setPrn((x) => ({ ...x, rxId })) }}>
              <option value="">Choose drug</option>{prnRx.map((rx) => <option key={rx.id} value={rx.id}>{rx.drug_name} {rx.dosage || ''}</option>)}
            </select>
            <input aria-label="Witness" style={input} placeholder="Witness (controlled)" value={prn.witness} onChange={(e) => setPrn((x) => ({ ...x, witness: e.target.value }))} />
            <input aria-label="PRN note" style={input} placeholder="Indication / pain score" value={prn.notes} onChange={(e) => setPrn((x) => ({ ...x, notes: e.target.value }))} />
            <button type="button" style={btn('#039855', '#fff')} disabled={busy || !prn.rxId} onClick={givePrn}>Give now</button>
          </div>
          {prn.rxId && <StockPick rows={stock} drug={prnRx.find((r) => String(r.id) === String(prn.rxId))?.drug_name} value={take.id} qty={take.qty} input={input} onChange={(id, qty) => setTake({ id, qty })} />}
        </div>
      )}

      <div style={{ borderTop: '1px solid #EAECF0', marginTop: 12, paddingTop: 10 }}>
        <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>Drugs this stay ({prescriptions.length + fromStock.length})</div>
        {!prescriptions.length && !fromStock.length && <div style={{ color: '#667085', fontSize: 12 }}>No drugs ordered or given yet.</div>}
        {prescriptions.map((rx) => {
          const last = given.find((g) => String(g.prescription_id) === String(rx.id))
          const times = given.filter((g) => String(g.prescription_id) === String(rx.id)).length
          return (
            <div key={rx.id} style={{ fontSize: 12, padding: '6px 0', borderBottom: '1px solid #F2F4F7' }}>
              <strong>{rx.drug_name}</strong> {[rx.dosage, rx.route, rx.frequency, rx.duration].filter(Boolean).join(' · ')}
              <div style={{ color: '#667085', fontSize: 11 }}>
                {rxState(rx)} · ordered {rx.created_at ? `${day(rx.created_at)} ${time(rx.created_at)}` : '—'}{rx.prescribed_by ? ` by ${rx.prescribed_by}` : ''}
                {last ? ` · given ${times}× (last ${day(last.administered_at)} ${time(last.administered_at)}${last.administered_by_name ? `, ${last.administered_by_name}` : ''})` : ' · not given on the ward yet'}
              </div>
            </div>
          )
        })}
        {fromStock.map((m) => (
          <div key={m.id} style={{ fontSize: 12, padding: '6px 0', borderBottom: '1px solid #F2F4F7' }}>
            <strong>{m.ward_stock?.drug_name || 'Drug'}</strong> × {Number(m.quantity)}
            <div style={{ color: '#667085', fontSize: 11 }}>Given from {m.ward_stock?.ward || 'department'} stock · {day(m.created_at)} {time(m.created_at)}{m.performed_by_name ? ` · ${m.performed_by_name}` : ''}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

const isPrn = (rx) => /as needed|prn|when required|sos/i.test(rx?.frequency || '')
/** Where the order is with the pharmacy. */
function rxState(rx) {
  const st = rx.status || 'Pending'
  if (st === 'Released' || st === 'Dispensed') return 'Dispensed by pharmacy'
  if (st === 'Approved') return 'Approved, waiting to be dispensed'
  if (st === 'Pending') return 'Waiting for pharmacy'
  return st
}
