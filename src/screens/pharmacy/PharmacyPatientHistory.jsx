// What the doctor saw, in brief, for the pharmacist checking a prescription: this visit's diagnosis, complaint,
// findings and plan, vitals and allergies, lab results, then earlier visits and earlier medicines.
import { useEffect, useState } from 'react'
import supabase from '../../supabase'
import { useHospital } from '../../context'
import { colors as C } from '../../theme'
import { ClerkingView } from '../../components/ClerkingNotes'
import { readSubstitution } from '../../utils/substitution'

const when = (value) => (value ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const clip = (text, length = 220) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > length ? `${t.slice(0, length - 1)}…` : t }
const diagnosisOf = (c) => {
  const rows = Array.isArray(c?.diagnoses_json) ? c.diagnoses_json : []
  const named = rows.map((d) => [d.code || d.icd10_code, d.description || d.label || d.text].filter(Boolean).join(' ')).filter(Boolean)
  if (named.length) return named.join('; ')
  return [c?.icd10_code || c?.icd_code, c?.icd10_description || c?.diagnosis].filter(Boolean).join(' ') || ''
}

const labText = (t) => `${t.test_type || t.test_name || 'Test'}: ${t.result_value || t.result_text || t.status || 'pending'}${t.is_abnormal || t.abnormal ? ' (abnormal)' : ''}`

// Earlier visits, newest first, each with its diagnosis, medicines and lab results. Records without a visit go by day.
export function buildTimeline({ consultations = [], medicines = [], labs = [], visits = [] }, visitId) {
  const byKey = new Map()
  const at = (row, id) => {
    const key = id || `day-${String(row.created_at || '').slice(0, 10)}`
    if (!byKey.has(key)) byKey.set(key, { key, date: row.created_at, type: '', doctor: '', diagnosis: '', complaint: '', medicines: [], labs: [] })
    return byKey.get(key)
  }
  visits.forEach((v) => Object.assign(at(v, v.id), { type: v.visit_type || '', doctor: v.assigned_doctor_name || '', complaint: v.chief_complaint || '' }))
  consultations.forEach((c) => {
    const entry = at(c, c.visit_id)
    entry.doctor = entry.doctor || c.doctor_name || ''
    entry.diagnosis = entry.diagnosis || diagnosisOf(c)
    entry.complaint = entry.complaint || c.presenting_complaint || ''
  })
  medicines.forEach((rx) => at(rx, rx.visit_id).medicines.push(rx))
  labs.forEach((t) => at(t, t.visit_id).labs.push(t))
  return [...byKey.values()].filter((entry) => entry.key !== visitId).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
}

function Row({ label, children }) {
  if (!children) return null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr)', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
      <div style={{ color: C.sub, fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em', paddingTop: 2 }}>{label}</div>
      <div style={{ color: C.text, overflowWrap: 'anywhere' }}>{children}</div>
    </div>
  )
}

export default function PharmacyPatientHistory({ group }) {
  const { hospitalId } = useHospital()
  const [data, setData] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const patientId = group.patientId
  const visitId = group.visitId

  useEffect(() => {
    if (!hospitalId || !patientId) { setData({ consultations: [], medicines: [], labs: [], visits: [], problems: 0 }); return undefined }
    let live = true
    ;(async () => {
      let problems = 0
      const safe = async (query) => { try { const { data: rows, error } = await query; if (error) problems += 1; return error ? [] : rows || [] } catch { problems += 1; return [] } }
      const [consultations, medicines, labs, visits] = await Promise.all([
        safe(supabase.from('consultations').select('*').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(20)),
        safe(supabase.from('prescriptions').select('*').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(80)),
        safe(supabase.from('lab_tests').select('*').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(60)),
        safe(supabase.from('visits').select('id, visit_number, visit_type, status, assigned_doctor_name, chief_complaint, created_at').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(20)),
      ])
      if (live) setData({ consultations, medicines, labs, visits, problems })
    })()
    return () => { live = false }
  }, [hospitalId, patientId, visitId])

  const box = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px', marginBottom: 10 }
  if (!data) return <div style={{ ...box, color: C.sub, fontSize: 13 }}>Loading clinical summary…</div>

  const current = data.consultations.find((c) => c.visit_id === visitId) || null
  const timeline = buildTimeline(data, visitId)
  const shown = showAll ? timeline : timeline.slice(0, 2)
  const v = group.latestVitals || {}
  const vitals = [
    v.bp_systolic && `BP ${v.bp_systolic}/${v.bp_diastolic || '—'}`,
    v.temperature_c && `T ${v.temperature_c}°C`,
    v.pulse_bpm && `Pulse ${v.pulse_bpm}`,
    v.oxygen_sat && `SpO₂ ${v.oxygen_sat}%`,
    v.weight_kg && `${v.weight_kg} kg`,
    v.height_cm && `${v.height_cm} cm`,
    v.blood_sugar && `Sugar ${v.blood_sugar}`,
  ].filter(Boolean).join(' · ')
  const labs = visitId ? data.labs.filter((t) => t.visit_id === visitId).map(labText) : []

  return (
    <section aria-label="Clinical summary" style={box}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 14, fontWeight: 800 }}>Clinical summary</div>
        <div style={{ fontSize: 12, color: C.sub }}>{current ? `${current.doctor_name ? `Dr. ${current.doctor_name} · ` : ''}${when(current.created_at)}` : 'No consultation note for this visit'}</div>
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        <Row label="Diagnosis">{current && (diagnosisOf(current) ? <b>{diagnosisOf(current)}</b> : null)}</Row>
        <Row label="Complaint">{clip(current?.presenting_complaint || group.chiefComplaint)}</Row>
        {current && <ClerkingView history={current.history || current.subjective_notes} exam={current.examination_findings || current.objective_notes} plan={current.treatment_plan || current.plan_notes} />}
        <Row label="Pregnancy">{current?.pregnancy_status && !/^(no|not|n\/a)/i.test(current.pregnancy_status) ? current.pregnancy_status : null}</Row>
        <Row label="Allergies">{group.allergies ? <span style={{ color: C.danger, fontWeight: 700 }}>{group.allergies}</span> : 'None recorded'}</Row>
        <Row label="Chronic">{group.chronicConditions ? clip(Array.isArray(group.chronicConditions) ? group.chronicConditions.join(', ') : group.chronicConditions, 120) : null}</Row>
        <Row label="Vitals">{vitals || null}</Row>
        <Row label="Lab">{labs.length ? labs.join(' · ') : null}</Row>
      </div>

      <div role="region" aria-label="Patient timeline" style={{ marginTop: 10, borderTop: `1px solid ${C.border}`, paddingTop: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Patient timeline</div>
          {timeline.length > 2 && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((open) => !open)}
              style={{ border: 0, background: 'transparent', color: C.primary, fontWeight: 700, fontSize: 12.5, cursor: 'pointer', padding: 0 }}>
              {showAll ? 'Show less' : `Show all ${timeline.length} visits`}
            </button>
          )}
        </div>
        {data.problems > 0 && <div role="alert" style={{ fontSize: 12, color: C.warn, marginBottom: 6 }}>Some history could not be loaded.</div>}
        {timeline.length === 0 && data.problems === 0 && <div style={{ fontSize: 12.5, color: C.sub }}>No earlier visits.</div>}
        <div style={{ display: 'grid', gap: 10 }}>
          {shown.map((visit) => (
            <div key={visit.key} style={{ borderLeft: `2px solid ${C.border}`, paddingLeft: 12, fontSize: 12.5, lineHeight: 1.5, overflowWrap: 'anywhere' }}>
              <div><b>{when(visit.date)}</b><span style={{ color: C.sub }}>{[visit.type, visit.doctor && `Dr. ${visit.doctor}`].filter(Boolean).map((t) => ` · ${t}`).join('')}</span></div>
              <div>{clip(visit.diagnosis || visit.complaint || 'No diagnosis recorded', 140)}</div>
              {visit.medicines.map((rx) => {
                const swap = readSubstitution(rx)
                return (
                  <div key={rx.id} style={{ color: C.sub }}>
                    <span style={{ color: C.text }}>{rx.drug_name}</span>{[rx.dosage, rx.frequency, rx.duration].filter(Boolean).length ? ` · ${[rx.dosage, rx.frequency, rx.duration].filter(Boolean).join(' ')}` : ''} · {rx.status || 'Pending'}
                    {swap && <span style={{ color: C.blue }}> · for {swap.from} ({swap.reason})</span>}
                  </div>
                )
              })}
              {visit.labs.length > 0 && <div style={{ color: C.sub }}>Lab: {visit.labs.map(labText).join(' · ')}</div>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
