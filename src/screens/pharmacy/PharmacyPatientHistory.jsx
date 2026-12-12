// What the doctor saw, in brief, for the pharmacist checking a prescription: this visit's diagnosis, complaint,
// findings and plan, vitals and allergies, lab results, then earlier visits and earlier medicines.
import { useEffect, useState } from 'react'
import supabase from '../../supabase'
import { useHospital } from '../../context'
import { colors as C } from '../../theme'

const when = (value) => (value ? new Date(value).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const clip = (text, length = 220) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > length ? `${t.slice(0, length - 1)}…` : t }
const diagnosisOf = (c) => {
  const rows = Array.isArray(c?.diagnoses_json) ? c.diagnoses_json : []
  const named = rows.map((d) => [d.code || d.icd10_code, d.description || d.label || d.text].filter(Boolean).join(' ')).filter(Boolean)
  if (named.length) return named.join('; ')
  return [c?.icd10_code || c?.icd_code, c?.icd10_description || c?.diagnosis].filter(Boolean).join(' ') || ''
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
  const [showPast, setShowPast] = useState(false)
  const patientId = group.patientId
  const visitId = group.visitId

  useEffect(() => {
    if (!hospitalId || !patientId) { setData({ consultations: [], medicines: [], labs: [] }); return undefined }
    let live = true
    ;(async () => {
      const safe = async (query) => { try { const { data: rows, error } = await query; return error ? [] : rows || [] } catch { return [] } }
      const [consultations, medicines, labs] = await Promise.all([
        safe(supabase.from('consultations').select('*').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(6)),
        safe(supabase.from('prescriptions').select('id, visit_id, drug_name, dosage, frequency, duration, status, created_at').eq('hospital_id', hospitalId).eq('patient_id', patientId).order('created_at', { ascending: false }).limit(30)),
        visitId ? safe(supabase.from('lab_tests').select('*').eq('hospital_id', hospitalId).eq('visit_id', visitId).limit(20)) : [],
      ])
      if (live) setData({ consultations, medicines, labs })
    })()
    return () => { live = false }
  }, [hospitalId, patientId, visitId])

  const box = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: '12px 14px', marginBottom: 10 }
  if (!data) return <div style={{ ...box, color: C.sub, fontSize: 13 }}>Loading clinical summary…</div>

  const current = data.consultations.find((c) => c.visit_id === visitId) || null
  const past = data.consultations.filter((c) => c !== current)
  const pastMedicines = data.medicines.filter((rx) => rx.visit_id !== visitId)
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
  const labs = data.labs.map((t) => `${t.test_type || t.test_name || 'Test'}: ${t.result_value || t.result_text || t.status || 'pending'}${t.is_abnormal || t.abnormal ? ' (abnormal)' : ''}`)

  return (
    <section aria-label="Clinical summary" style={box}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 14, fontWeight: 800 }}>Clinical summary</div>
        <div style={{ fontSize: 12, color: C.sub }}>{current ? `${current.doctor_name ? `Dr. ${current.doctor_name} · ` : ''}${when(current.created_at)}` : 'No consultation note for this visit'}</div>
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        <Row label="Diagnosis">{current && (diagnosisOf(current) ? <b>{diagnosisOf(current)}</b> : null)}</Row>
        <Row label="Complaint">{clip(current?.presenting_complaint || group.chiefComplaint)}</Row>
        <Row label="Findings">{clip(current?.examination_findings || current?.objective_notes)}</Row>
        <Row label="Plan">{clip(current?.treatment_plan || current?.plan_notes)}</Row>
        <Row label="Pregnancy">{current?.pregnancy_status && !/^(no|not|n\/a)/i.test(current.pregnancy_status) ? current.pregnancy_status : null}</Row>
        <Row label="Allergies">{group.allergies ? <span style={{ color: C.danger, fontWeight: 700 }}>{group.allergies}</span> : 'None recorded'}</Row>
        <Row label="Chronic">{group.chronicConditions ? clip(Array.isArray(group.chronicConditions) ? group.chronicConditions.join(', ') : group.chronicConditions, 120) : null}</Row>
        <Row label="Vitals">{vitals || null}</Row>
        <Row label="Lab">{labs.length ? labs.join(' · ') : null}</Row>
      </div>

      {(past.length > 0 || pastMedicines.length > 0) && (
        <div style={{ marginTop: 10, borderTop: `1px solid ${C.border}`, paddingTop: 8 }}>
          <button type="button" aria-expanded={showPast} onClick={() => setShowPast((open) => !open)}
            style={{ border: 0, background: 'transparent', color: C.primary, fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: 0 }}>
            {showPast ? 'Hide history' : `History: ${past.length} earlier visit${past.length === 1 ? '' : 's'} · ${pastMedicines.length} earlier medicine${pastMedicines.length === 1 ? '' : 's'}`}
          </button>
          {showPast && (
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              {past.map((c) => (
                <div key={c.id} style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                  <div><b>{when(c.created_at)}</b>{c.doctor_name ? ` · Dr. ${c.doctor_name}` : ''}</div>
                  <div style={{ color: C.sub }}>{clip(diagnosisOf(c) || c.presenting_complaint || 'No diagnosis recorded', 140)}</div>
                </div>
              ))}
              {pastMedicines.length > 0 && (
                <div style={{ fontSize: 12.5, lineHeight: 1.6 }}>
                  <div style={{ fontWeight: 700, marginBottom: 2 }}>Earlier medicines</div>
                  {pastMedicines.slice(0, 12).map((rx) => (
                    <div key={rx.id} style={{ color: C.sub }}>
                      {when(rx.created_at)} · <span style={{ color: C.text }}>{rx.drug_name}</span>{[rx.dosage, rx.frequency, rx.duration].filter(Boolean).length ? ` · ${[rx.dosage, rx.frequency, rx.duration].filter(Boolean).join(' ')}` : ''} · {rx.status || 'Pending'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
