// Patient orders a ward or department pharmacy has to dispense: prescriptions still waiting for patients this place
// serves (a ward's own beds; a department pharmacy's departments; the inpatient pharmacy's admitted patients).
// Dispensing itself happens in Pharmacy, already working at this place, with the same checks as the main pharmacy.
import { useEffect, useState } from 'react'
import PaginationBar, { paginateItems } from '../../components/PaginationBar'
import supabase from '../../supabase'
import { C, s } from '../ncd/ui'

const CLOSED = ['Completed', 'Discharged', 'Closed', 'Cancelled']
const STATION_KEY = 'remedacare.pharmacy.station'
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
const hm = (v) => (v ? new Date(v).toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

/** Does this place serve the visit? A ward serves its beds; a department pharmacy its departments until a bed. */
export function placeServesVisit(place, visit) {
  if (!place || !visit) return false
  const list = place.departments || []
  if (same(visit.ward, place.name) && visit.bed_no) return true
  if (list.some((d) => same(d, 'inpatient'))) return Boolean(visit.ward && visit.bed_no)
  if (visit.ward && visit.bed_no) return list.some((d) => same(d, visit.ward))
  return list.some((d) => same(d, visit.speciality) || same(d, visit.department))
}

export default function PlaceOrders({ hospitalId, place, navigate }) {
  const [rows, setRows] = useState(undefined)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!hospitalId || !place) return undefined
    let live = true
    void (async () => {
      const { data: rx } = await supabase.from('prescriptions').select('*').eq('hospital_id', hospitalId).in('status', ['Pending', 'Approved'])
        .order('created_at', { ascending: true }).limit(500)
      const ids = [...new Set((rx || []).map((r) => r.visit_id).filter(Boolean))]
      const { data: visits } = ids.length
        ? await supabase.from('visits').select('id, status, ward, bed_no, speciality, department, visit_number, patients(full_name, patient_number)').in('id', ids.slice(0, 300))
        : { data: [] }
      if (!live) return
      const byId = new Map((visits || []).map((v) => [v.id, v]))
      setRows((rx || []).map((r) => ({ ...r, visit: byId.get(r.visit_id) }))
        .filter((r) => r.visit && !CLOSED.includes(r.visit.status) && placeServesVisit(place, r.visit)))
    })()
    return () => { live = false }
  }, [hospitalId, place, tick])

  const [page, setPage] = useState(1)
  const open = () => { try { localStorage.setItem(STATION_KEY, place.name) } catch { /* private mode */ } navigate?.('/pharmacy') }
  if (rows === undefined) return <div style={{ ...s.card, ...s.sub }} role="status">Loading orders…</div>
  const patients = [...new Map(rows.map((r) => [r.visit_id, r.visit])).values()]
  const shown = paginateItems(patients, page, 20)
  return (
    <div style={s.card}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
        <b style={{ flex: 1 }}>Orders to dispense · {patients.length} patients, {rows.length} drugs</b>
        <button type="button" style={{ ...s.btn, ...s.ghost, padding: '5px 10px' }} onClick={() => setTick((t) => t + 1)}>Refresh</button>
        <button type="button" style={{ ...s.btn, ...s.pri, padding: '5px 10px' }} onClick={open}>Dispense in Pharmacy</button>
      </div>
      {!rows.length && <div style={s.sub}>No orders waiting for {place.name}.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))', columnGap: 16 }}>
      {shown.items.map((v) => (
        <div key={v.id} style={{ borderTop: `1px solid ${C.border}`, padding: '8px 0' }}>
          <div style={{ fontSize: 13 }}><b>{v.patients?.full_name || 'Patient'}</b> <span style={s.sub}>{[v.ward && v.bed_no ? `${v.ward} · bed ${v.bed_no}` : v.speciality, v.visit_number].filter(Boolean).join(' · ')}</span></div>
          {rows.filter((r) => r.visit_id === v.id).map((r) => (
            <div key={r.id} style={{ fontSize: 12, marginTop: 3 }}>
              {r.drug_name} {[r.dosage, r.route, r.frequency, r.duration].filter(Boolean).join(' · ')}
              <span style={s.sub}> · {r.status === 'Approved' ? 'checked, ready to dispense' : 'waiting for check'}{r.prescribed_by ? ` · ${r.prescribed_by}` : ''} {hm(r.created_at)}</span>
            </div>
          ))}
        </div>
      ))}
      </div>
      {patients.length > 20 && <PaginationBar page={shown.page} pageSize={20} total={patients.length} onPageChange={setPage} compact />}
    </div>
  )
}
