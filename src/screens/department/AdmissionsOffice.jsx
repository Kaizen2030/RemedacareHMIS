// Admissions & Beds: the hospital-wide office of the nursing officer in charge and the admissions desk (the
// "Inpatient / Wards" department). Patients stay under the specialty that admitted them; this office finds them a
// bed, watches every ward, and makes sure each discharge leaves with its running bill settled.
import { useCallback, useEffect, useMemo, useState } from 'react'
import supabase from '../../supabase'
import PaginationBar, { paginateItems } from '../../components/PaginationBar'
import { withWaitingVisits } from '../../utils/bedRequests'
import { isSelfPayMethod } from '../../utils/payments/invoices'
import { localDateKey } from '../../utils/scheduling'

export const OFFICE_TABS = [
  { id: 'requests', label: 'Bed requests' },
  { id: 'board', label: 'Bed board' },
  { id: 'discharges', label: 'Discharges due' },
  { id: 'bills', label: 'Running bills' },
]
export const OFFICE_DEPARTMENT = 'Inpatient / Wards'
export const OFFICE_TITLE = 'Admissions & Beds'

const OPEN = ['Pending', 'Flagged', 'Queued']
const lower = (v) => String(v || '').trim().toLowerCase()
const hoursSince = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 3600000)) : null)
const daysSince = (iso) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : null)
const kes = (n) => `KES ${Math.round(Number(n || 0)).toLocaleString('en-KE')}`
const waitText = (h) => (h == null ? '—' : h < 1 ? 'under 1 h' : h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`)

/** Everything the office shows, from plain rows. One row per patient in every list. */
export function officeLists({ wards = [], beds = [], admissions = [], requests = [], visits = [], invoices = [], patients = [] }, today = localDateKey(new Date())) {
  const byPatient = new Map(patients.map((p) => [p.id, p]))
  const wardName = new Map(wards.map((w) => [w.id, w.name]))
  const priority = { Emergency: 0, Urgent: 1, Routine: 2 }

  const seen = new Set()
  const waiting = withWaitingVisits(requests, visits, wards, admissions)
    .filter((r) => OPEN.includes(r.status || 'Pending'))
    .filter((r) => { const k = String(r.patient_id || r.id); if (seen.has(k)) return false; seen.add(k); return true })
    .map((r) => ({ ...r, patient: r.patients || byPatient.get(r.patient_id) || null, hours: hoursSince(r.created_at), ward: r.requested_ward || wardName.get(r.requested_ward_id) || '' }))
    .sort((a, b) => (priority[a.priority] ?? 3) - (priority[b.priority] ?? 3) || (b.hours ?? 0) - (a.hours ?? 0))

  const board = wards.map((w) => {
    const mine = beds.filter((b) => b.ward_id === w.id)
    const count = (s) => mine.filter((b) => (b.status || 'Free') === s).length
    const used = mine.filter((b) => b.patient_id || ['Occupied', 'Critical'].includes(b.status)).length
    return { id: w.id, name: w.name, type: w.ward_type || '', total: mine.length, used, free: count('Free'), critical: count('Critical'), cleaning: count('Cleaning') + count('Maintenance'), reserved: count('Reserved'), pct: mine.length ? Math.round((used / mine.length) * 100) : 0 }
  }).sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name))

  const bedOf = new Map(beds.filter((b) => b.patient_id).map((b) => [b.patient_id, b]))
  const active = []
  const had = new Set()
  for (const a of admissions.filter((x) => lower(x.status) === 'active')) {
    if (had.has(a.patient_id)) continue
    had.add(a.patient_id)
    const bed = bedOf.get(a.patient_id)
    active.push({ ...a, patient: byPatient.get(a.patient_id) || null, wardName: wardName.get(bed?.ward_id) || a.ward || '', bedNo: bed?.bed_number || a.bed_no || '', visitId: a.visit_id || bed?.visit_id || null, days: daysSince(a.admission_date || a.created_at), target: a.target_discharge_date ? String(a.target_discharge_date).slice(0, 10) : null })
  }

  const billsFor = (visitId) => invoices.filter((i) => visitId && String(i.visit_id) === String(visitId) && i.status !== 'Cancelled')
  const withBill = active.map((a) => {
    const bills = billsFor(a.visitId)
    const total = bills.reduce((s, i) => s + Number(i.amount_kes || 0), 0)
    const cash = bills.filter((i) => !i.insurer && isSelfPayMethod(i.payment_method)).reduce((s, i) => s + Math.max(0, Number(i.balance_kes || 0)), 0)
    const claim = bills.filter((i) => i.insurer || !isSelfPayMethod(i.payment_method)).reduce((s, i) => s + Math.max(0, Number(i.balance_kes || 0)), 0)
    const payer = bills.find((i) => i.insurer)?.insurer || bills.find((i) => !isSelfPayMethod(i.payment_method))?.payment_method || (bills.length ? 'Cash' : '—')
    return { ...a, total, cash, claim, payer }
  })

  const discharges = withBill.filter((a) => a.target && a.target <= today).sort((a, b) => a.target.localeCompare(b.target))
  const bills = [...withBill].sort((a, b) => b.cash - a.cash || b.total - a.total)
  return { waiting, board, discharges, bills, active: withBill }
}

export default function AdmissionsOffice({ hospitalId, view, navigate, css, SectionCard, EmptyState, onCounts }) {
  const [data, setData] = useState({})
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(25)

  const load = useCallback(async () => {
    if (!hospitalId) return
    const [w, b, a, r, v] = await Promise.all([
      supabase.from('wards').select('*').eq('hospital_id', hospitalId).order('name'),
      supabase.from('beds').select('id, ward_id, bed_number, status, patient_id, visit_id').eq('hospital_id', hospitalId),
      supabase.from('admissions').select('*').eq('hospital_id', hospitalId).eq('status', 'Active').limit(1000),
      supabase.from('ward_bed_requests').select('*, patients(*)').eq('hospital_id', hospitalId).order('created_at', { ascending: false }).limit(300),
      supabase.from('visits').select('*, patients(*)').eq('hospital_id', hospitalId).eq('status', 'Admission Requested').limit(300),
    ])
    const failed = [w, b, a].find((x) => x.error)
    setError(failed ? failed.error.message : '')
    const admissions = a.data || []
    const visitIds = [...new Set([...admissions.map((x) => x.visit_id), ...(b.data || []).filter((x) => x.patient_id).map((x) => x.visit_id)].filter(Boolean))]
    const patientIds = [...new Set(admissions.map((x) => x.patient_id).filter(Boolean))]
    const [inv, pat] = await Promise.all([
      visitIds.length ? supabase.from('invoices').select('id, visit_id, amount_kes, balance_kes, status, insurer, payment_method').eq('hospital_id', hospitalId).in('visit_id', visitIds) : { data: [] },
      patientIds.length ? supabase.from('patients').select('id, full_name, patient_number, age, gender').eq('hospital_id', hospitalId).in('id', patientIds) : { data: [] },
    ])
    setData({ wards: w.data || [], beds: b.data || [], admissions, requests: r.error ? [] : r.data || [], visits: v.data || [], invoices: inv.data || [], patients: pat.data || [] })
  }, [hospitalId])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const refresh = () => void load()
    window.addEventListener('remedacare:workflow_changed', refresh)
    const timer = setInterval(refresh, 60000)
    return () => { window.removeEventListener('remedacare:workflow_changed', refresh); clearInterval(timer) }
  }, [load])
  useEffect(() => { setPage(1) }, [view])

  const lists = useMemo(() => officeLists(data), [data])
  const freeBeds = lists.board.reduce((s, w) => s + w.free, 0)
  useEffect(() => { onCounts?.({ requests: lists.waiting.length, board: freeBeds, discharges: lists.discharges.length, bills: lists.bills.filter((x) => x.cash > 0).length }) }, [lists, freeBeds, onCounts])

  if (!OFFICE_TABS.some((t) => t.id === view)) return null
  const rows = view === 'requests' ? lists.waiting : view === 'board' ? lists.board : view === 'discharges' ? lists.discharges : lists.bills
  const shown = paginateItems(rows, page, size)
  const pager = rows.length > size || size !== 25
    ? <PaginationBar page={shown.page} pageSize={size} total={rows.length} onPageChange={setPage} onPageSizeChange={(n) => { setSize(n); setPage(1) }} compact />
    : null
  const who = (r) => (
    <>
      <div style={{ fontWeight: 700 }}>{r.patient?.full_name || r.patient_name || '—'}</div>
      <div style={{ fontSize: 12, color: '#475467' }}>{[r.patient?.patient_number, r.patient?.age ? `${r.patient.age}y` : null, r.patient?.gender].filter(Boolean).join(' · ')}</div>
    </>
  )
  const open = (label = 'Open in Wards') => <button type="button" style={{ ...css.backBtn, padding: '5px 12px' }} onClick={() => navigate?.('wards')}>{label}</button>
  const table = (heads, body) => (
    <div style={{ overflowX: 'auto' }}>
      <table style={css.table}>
        <thead><tr>{heads.map((h, i) => <th key={i} style={css.th}>{h}</th>)}</tr></thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  )
  const td = css.td

  let body
  if (view === 'requests') {
    body = (
      <SectionCard title="Bed requests" count={rows.length} note={rows.length ? `${rows.length} waiting for a bed · ${freeBeds} beds free now.` : null}>
        {rows.length === 0 ? <EmptyState message="Nobody is waiting for a bed." /> : table(['Patient', 'From', 'Doctor', 'Ward asked for', 'Priority', 'Waiting', ''], shown.items.map((r) => (
          <tr key={r.id}>
            <td style={td}>{who(r)}</td>
            <td style={td}>{r.admitting_department || r.requesting_department || '—'}</td>
            <td style={td}>{r.referring_doctor || r.requested_by || '—'}</td>
            <td style={td}>{r.ward || 'Any'}</td>
            <td style={{ ...td, fontWeight: r.priority === 'Routine' ? 400 : 700 }}>{r.priority || 'Routine'}</td>
            <td style={{ ...td, whiteSpace: 'nowrap' }}>{waitText(r.hours)}</td>
            <td style={{ ...td, textAlign: 'right' }}>{open('Assign bed')}</td>
          </tr>
        )))}
        {pager}
      </SectionCard>
    )
  } else if (view === 'board') {
    const total = lists.board.reduce((s, w) => s + w.total, 0)
    const used = lists.board.reduce((s, w) => s + w.used, 0)
    body = (
      <SectionCard title="Bed board" count={lists.board.length} note={total ? `${used} of ${total} beds in use (${Math.round((used / total) * 100)}%) · ${freeBeds} free.` : null}>
        {rows.length === 0 ? <EmptyState message="No wards yet. Add them in Wards." /> : table(['Ward', 'Beds', 'In use', 'Free', 'Critical', 'Cleaning / repair', 'Reserved', 'Full', ''], shown.items.map((w) => (
          <tr key={w.id}>
            <td style={td}><div style={{ fontWeight: 700 }}>{w.name}</div><div style={{ fontSize: 12, color: '#475467' }}>{w.type}</div></td>
            <td style={td}>{w.total}</td>
            <td style={td}>{w.used}</td>
            <td style={{ ...td, fontWeight: 700 }}>{w.free}</td>
            <td style={td}>{w.critical || '—'}</td>
            <td style={td}>{w.cleaning || '—'}</td>
            <td style={td}>{w.reserved || '—'}</td>
            <td style={{ ...td, fontWeight: w.pct >= 90 ? 700 : 400, color: w.pct >= 90 ? '#912018' : undefined }}>{w.total ? `${w.pct}%` : '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{open()}</td>
          </tr>
        )))}
        {pager}
      </SectionCard>
    )
  } else if (view === 'discharges') {
    body = (
      <SectionCard title="Discharges due" count={rows.length} note={rows.length ? 'Expected to go home today or overdue. Cash owed is settled before they leave; SHA and insurance are claimed after.' : null}>
        {rows.length === 0 ? <EmptyState message="No discharges due today." /> : table(['Patient', 'Ward and bed', 'Under', 'Days in', 'Expected', 'Cash to pay', 'To claim', ''], shown.items.map((r) => (
          <tr key={r.id}>
            <td style={td}>{who(r)}</td>
            <td style={td}>{[r.wardName, r.bedNo && `Bed ${r.bedNo}`].filter(Boolean).join(' · ') || '—'}</td>
            <td style={td}>{[r.admitting_department, r.admitting_doctor].filter(Boolean).join(' · ') || '—'}</td>
            <td style={td}>{r.days ?? '—'}</td>
            <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 700, color: r.target < localDateKey(new Date()) ? '#912018' : undefined }}>{r.target}{r.target < localDateKey(new Date()) ? ' (overdue)' : ''}</td>
            <td style={{ ...td, fontWeight: 700 }}>{r.cash ? kes(r.cash) : 'Nil'}</td>
            <td style={td}>{r.claim ? kes(r.claim) : '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{open('Discharge')}</td>
          </tr>
        )))}
        {pager}
      </SectionCard>
    )
  } else {
    const owed = lists.bills.reduce((s, r) => s + r.cash, 0)
    const claim = lists.bills.reduce((s, r) => s + r.claim, 0)
    body = (
      <SectionCard title="Running bills" count={rows.length} note={rows.length ? `Admitted now: cash still owed ${kes(owed)} · to claim from SHA / insurers ${kes(claim)}. Bed-days are added at the final bill.` : null}>
        {rows.length === 0 ? <EmptyState message="Nobody is admitted." /> : table(['Patient', 'Ward and bed', 'Days in', 'Payer', 'Billed so far', 'Cash owed', 'To claim', ''], shown.items.map((r) => (
          <tr key={r.id}>
            <td style={td}>{who(r)}</td>
            <td style={td}>{[r.wardName, r.bedNo && `Bed ${r.bedNo}`].filter(Boolean).join(' · ') || '—'}</td>
            <td style={td}>{r.days ?? '—'}</td>
            <td style={td}>{r.payer}</td>
            <td style={td}>{kes(r.total)}</td>
            <td style={{ ...td, fontWeight: 700 }}>{r.cash ? kes(r.cash) : 'Nil'}</td>
            <td style={td}>{r.claim ? kes(r.claim) : '—'}</td>
            <td style={{ ...td, textAlign: 'right' }}>{open()}</td>
          </tr>
        )))}
        {pager}
      </SectionCard>
    )
  }
  return (
    <>
      {error && <div role="alert" style={{ color: '#912018', fontSize: 13, marginBottom: 8 }}>{error}</div>}
      {body}
    </>
  )
}
