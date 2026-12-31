// Care team for the patient in this bed: everyone who has done something for this stay (admitting doctor,
// doctors who saw them, nurses, lab, pharmacy, ward stock), what they did and when, newest first. One place to
// see who is responsible and whom to follow up with, and the trail for an audit.
import { useEffect, useMemo, useState } from 'react'
import supabase from '../../supabase'
import PaginationBar, { paginateItems } from '../../components/PaginationBar'

const ROLE_ORDER = ['Responsible doctor', 'Doctor', 'Nurse', 'Lab', 'Pharmacy', 'Ward stock', 'Bed / transfer']
const clean = (v) => String(v || '').trim().replace(/\s+/g, ' ')
const isPlaceholder = (v) => /^(current nurse|staff|system|unknown|—|-)$/i.test(clean(v))
const when = (iso) => (iso ? new Date(iso).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

/** Every action with a person's name, from the rows of this stay. Pure, for testing. */
export function careEvents({ visit = {}, admission = {}, consultations = [], rounds = [], prescriptions = [], doses = [], labs = [], notes = [], vitals = [], moves = [], transfers = [] }) {
  const out = []
  const add = (who, role, what, at) => { if (clean(who) && !isPlaceholder(who)) out.push({ who: clean(who).replace(/^dr\.?\s+/i, 'Dr. '), role, what, at: at || null }) }
  add(admission.admitting_doctor, 'Responsible doctor', `Admitted under ${admission.admitting_department || 'their team'}`, admission.admission_date || admission.created_at)
  add(visit.assigned_doctor_name, 'Responsible doctor', 'Doctor in charge of this visit', visit.updated_at || visit.created_at)
  for (const c of consultations) add(c.doctor_name, 'Doctor', `Consultation${c.diagnosis ? `: ${c.diagnosis}` : ''}`, c.created_at)
  for (const r of rounds) add(r.clinician_name, 'Doctor', `Ward round${r.condition ? ` (${r.condition})` : ''}`, r.note_date || r.created_at)
  for (const p of prescriptions) {
    add(p.prescribed_by, 'Doctor', `Prescribed ${p.drug_name}`, p.created_at)
    add(p.approved_by, 'Pharmacy', `Checked ${p.drug_name}`, p.approved_at || p.updated_at)
    add(p.dispensed_by, 'Pharmacy', `Dispensed ${p.drug_name}${p.dispensed_from ? ` at ${p.dispensed_from}` : ''}`, p.dispensed_at)
  }
  for (const d of doses) add(d.administered_by_name, 'Nurse', `Gave ${d.drug_name}`, d.administered_at)
  for (const l of labs) {
    add(l.ordered_by, 'Doctor', `Ordered ${l.test_type}`, l.ordered_at || l.created_at)
    add(l.collected_by, 'Lab', `Took sample: ${l.test_type}`, l.collected_at)
    add(l.performed_by, 'Lab', `Ran ${l.test_type}`, l.completed_at || l.updated_at)
    add(l.verified_by, 'Lab', `Verified ${l.test_type}`, l.verified_at || l.completed_at)
  }
  for (const n of notes) add(n.nurse_name || n.recorded_by, 'Nurse', `Nursing note${n.shift ? ` (${n.shift})` : ''}`, n.created_at || n.recorded_at)
  for (const v of vitals) add(v.recorded_by, 'Nurse', 'Recorded vitals', v.recorded_at || v.created_at)
  for (const m of moves) add(m.performed_by_name, 'Ward stock', `${m.kind === 'use' ? 'Gave from ward stock' : m.kind}: ${m.ward_stock?.drug_name || ''} × ${Number(m.quantity || 0)}`, m.created_at)
  for (const t of transfers) add(t.requested_by, 'Bed / transfer', `Asked to move bed${t.reason ? `: ${t.reason}` : ''}`, t.created_at)
  return out.sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
}

/** One line per person: their role, how many things they did and the latest. */
export function careTeam(events) {
  const people = new Map()
  for (const e of events) {
    const key = e.who.toLowerCase().replace(/^dr\.?\s+/, '')   // 'Dr. Esther Mutua' and 'Esther Mutua' are one person
    const p = people.get(key) || { who: e.who, roles: new Set(), count: 0, last: null, lastWhat: '' }
    if (/^dr\./i.test(e.who)) p.who = e.who
    p.roles.add(e.role); p.count += 1
    if (!p.last || new Date(e.at || 0) > new Date(p.last || 0)) { p.last = e.at; p.lastWhat = e.what }
    people.set(key, p)
  }
  const rank = (p) => Math.min(...[...p.roles].map((r) => ROLE_ORDER.indexOf(r)))
  return [...people.values()].map((p) => ({ ...p, roles: [...p.roles].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b)) }))
    .sort((a, b) => rank(a) - rank(b) || new Date(b.last || 0) - new Date(a.last || 0))
}

export default function WardCareTeam({ visitId, patientId, hospitalId, visit, admission }) {
  const [rows, setRows] = useState(undefined)
  const [page, setPage] = useState(1)
  useEffect(() => {
    if (!visitId) return undefined
    let live = true
    const q = (table, cols = '*') => {
      let x = supabase.from(table).select(cols).eq('visit_id', visitId)
      if (hospitalId) x = x.eq('hospital_id', hospitalId)
      return Promise.resolve(x.limit(500)).then((r) => (r?.error ? [] : r?.data || []), () => [])
    }
    Promise.all([
      q('consultations'), q('ward_round_notes'), q('prescriptions'), q('mar_doses'), q('lab_tests'), q('nursing_notes'), q('vitals'),
      q('ward_stock_moves', '*, ward_stock(drug_name)'),
      patientId ? Promise.resolve(supabase.from('bed_transfers').select('*').eq('patient_id', patientId).limit(100)).then((r) => r?.data || [], () => []) : [],
      admission ? [admission] : q('admissions'),
    ]).then(([consultations, rounds, prescriptions, doses, labs, notes, vitals, moves, transfers, adm]) => {
      if (!live) return
      setRows({ consultations, rounds, prescriptions, doses: doses.filter((d) => !d.status || d.status === 'given'), labs, notes, vitals, moves, transfers, admission: (adm || []).find((a) => String(a.status || '').toLowerCase() === 'active') || adm?.[0] || {} })
    })
    return () => { live = false }
  }, [visitId, patientId, hospitalId, admission])
  const events = useMemo(() => (rows ? careEvents({ ...rows, visit: visit || {} }) : []), [rows, visit])
  const team = useMemo(() => careTeam(events), [events])
  if (rows === undefined) return <div style={{ color: '#667085', fontSize: 12 }} role="status">Loading care team…</div>
  const shown = paginateItems(events, page, 20)
  const th = { textAlign: 'left', fontSize: 10.5, color: '#667085', textTransform: 'uppercase', letterSpacing: '.4px', padding: '6px 8px', borderBottom: '1px solid #EAECF0' }
  const td = { fontSize: 12, padding: '7px 8px', borderBottom: '1px solid #F2F4F7', verticalAlign: 'top' }
  return (
    <section aria-label="Care team">
      <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Who is looking after this patient</div>
      {!team.length ? <div style={{ color: '#667085', fontSize: 12 }}>Nobody has recorded anything for this stay yet.</div> : (
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14 }}>
          <thead><tr><th style={th}>Name</th><th style={th}>Role</th><th style={th}>Actions</th><th style={th}>Last</th></tr></thead>
          <tbody>{team.map((p) => (
            <tr key={p.who}>
              <td style={{ ...td, fontWeight: 700 }}>{p.who}</td>
              <td style={td}>{p.roles.join(', ')}</td>
              <td style={td}>{p.count}</td>
              <td style={td}>{p.lastWhat}<div style={{ color: '#667085' }}>{when(p.last)}</div></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {events.length > 0 && <>
        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>Everything done, newest first</div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>When</th><th style={th}>Who</th><th style={th}>Role</th><th style={th}>What</th></tr></thead>
          <tbody>{shown.items.map((e, i) => (
            <tr key={`${e.at}-${i}`}><td style={{ ...td, whiteSpace: 'nowrap', color: '#667085' }}>{when(e.at)}</td><td style={{ ...td, fontWeight: 600 }}>{e.who}</td><td style={td}>{e.role}</td><td style={td}>{e.what}</td></tr>
          ))}</tbody>
        </table>
        {events.length > 20 && <PaginationBar page={shown.page} pageSize={20} total={events.length} onPageChange={setPage} compact />}
      </>}
    </section>
  )
}
