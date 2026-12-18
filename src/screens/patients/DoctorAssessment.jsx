// "See patient" from the queue: the same note sections as the Consultation page, then where the patient goes next.
// Saves a consultation record, so the note shows in the history, the pharmacy summary and the timeline. Closing keeps
// the note as a draft that also opens on the Consultation page.
import { useEffect, useRef, useState } from 'react'
import supabase from '../../supabase'
import DiagnosisPicker from '../../components/DiagnosisPicker'
import { ClerkingPaste, ClerkingSections, ClerkingView } from '../../components/ClerkingNotes'
import usePatientAccessLog from '../../hooks/useAccessLog'
import { notifyError, notifySuccess, notifyWarning } from '../../notifications'
import { addNoteToForm, fillBackground, lastBackground } from '../../utils/clerking'
import { clearLocalConsultationDraft, readLocalConsultationDraft, writeLocalConsultationDraft } from '../../utils/consultationDraft'
import { logAudit } from '../../utils/audit'
import { useNarrow } from '../../ui'

const NOTE_KEYS = ['history', 'examination_findings', 'diagnosis', 'treatment_plan']
const DISPOSITION = { Lab: 'Send to Lab', Pharmacy: 'Send to Pharmacy', Admitted: 'Admit - Inpatient', Completed: 'OPD - Send Home' }
const onShift = (d) => Boolean(d.current_shift) && !d.current_shift.toLowerCase().includes('off')
const time = (x) => new Date(x?.saved_at || 0).getTime() || 0

export default function DoctorAssessment({ visit, hospitalId, userRole, doctors = [], departmentOptions = [], canLab, canAdmit, styles: s, onClose, onSaved, onOpenFull = null }) {
  const phone = useNarrow(720)
  const p = visit.patients || {}
  const allowed = usePatientAccessLog(hospitalId, visit.patient_id, 'consultation')
  const start = useRef({ presenting_complaint: visit.chief_complaint || '', history: '', examination_findings: '', diagnosis: '', icd_code: '', icd10_code: '', icd10_description: '', treatment_plan: '',
    doctor_name: visit.assigned_doctor_name || '', speciality: visit.speciality || '' }).current
  const [form, setForm] = useState(start)
  const [draft, setDraft] = useState(null)
  const [previous, setPrevious] = useState([])
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const recordSaved = useRef(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    let live = true
    void (async () => {
      const local = readLocalConsultationDraft(visit.id)
      const [remote, prev] = await Promise.all([
        supabase.from('consultation_drafts').select('*').eq('visit_id', visit.id).maybeSingle().then((r) => r.data, () => null),
        supabase.from('consultations').select('*').eq('patient_id', visit.patient_id).eq('hospital_id', hospitalId).order('created_at', { ascending: false }).limit(10).then((r) => r.data, () => null),
      ])
      if (!live) return
      let found = null
      try {
        const newest = time(local) > time(remote) ? local : remote
        found = newest?.form_data ? { ...newest, ...JSON.parse(newest.form_data), form_data: undefined } : newest
      } catch { found = local }
      if (found?.form) { setDraft(found); setForm((f) => ({ ...f, ...found.form })) }
      setPrevious(prev || [])
      setReady(true)
    })()
    return () => { live = false }
  }, [visit.id, visit.patient_id, hospitalId])

  const written = NOTE_KEYS.some((k) => String(form[k] || '').trim())
  const changed = Object.keys(start).some((k) => (form[k] || '') !== ((draft?.form || start)[k] || ''))
  const keepDraft = () => {
    if (!changed) return
    writeLocalConsultationDraft(visit.id, { ...draft, hospital_id: hospitalId, visit_id: visit.id, patient_id: visit.patient_id, form: { ...draft?.form, ...form }, saved_at: new Date().toISOString() })
  }
  const close = () => {
    if (saving) return
    keepDraft()
    if (changed && written) notifySuccess('Notes kept as a draft on this computer.')
    onClose()
  }
  const openFull = () => { keepDraft(); onOpenFull() }
  const hasOrders = [...(draft?.rxList || []).map((r) => r?.drug_name), ...(draft?.labOrders || []).map((r) => r?.test_type), ...(draft?.radiologyOrders || []).map((r) => r?.modality || r?.clinical_indication)]
    .some((x) => String(x || '').trim())

  async function send(status) {
    if (!form.doctor_name.trim()) { notifyWarning('Enter doctor name.'); return }
    if (hasOrders) { notifyWarning('The saved draft has prescriptions or test orders. Press "Full consultation" to send them too.'); return }
    setSaving(true)
    try {
      const diagnosis = form.diagnosis.trim()
      if (written && !recordSaved.current) {
        const row = {
          hospital_id: hospitalId, visit_id: visit.id, patient_id: visit.patient_id, doctor_name: form.doctor_name.trim(), speciality: form.speciality || null,
          presenting_complaint: form.presenting_complaint, history: form.history, examination_findings: form.examination_findings,
          diagnosis: diagnosis || null, icd_code: form.icd_code || null, icd10_code: form.icd10_code || form.icd_code || null, icd10_description: form.icd10_description || null,
          treatment_plan: form.treatment_plan, disposition: DISPOSITION[status], created_at: new Date().toISOString(),
        }
        let { error } = await supabase.from('consultations').insert(row)
        // some databases insist on a diagnosis; a patient going to the lab may not have one yet
        if (error?.code === '23502' && !diagnosis) ({ error } = await supabase.from('consultations').insert({ ...row, diagnosis: 'Not yet diagnosed' }))
        if (error) { notifyError('Notes not saved: ' + error.message); return }
        recordSaved.current = true // a retry after a failed visit update must not save the note twice
      }
      const { error } = await supabase.from('visits').update({ assigned_doctor_name: form.doctor_name.trim(), speciality: form.speciality, status, ...(diagnosis ? { doctor_notes: diagnosis } : {}) })
        .eq('id', visit.id).eq('hospital_id', hospitalId)
      if (error) { notifyError('Patient not sent: ' + error.message); return }
      await supabase.from('consultation_drafts').delete().eq('visit_id', visit.id)
      clearLocalConsultationDraft(visit.id)
      if (written) void logAudit(supabase, { hospitalId, userRole, action: 'consultation_saved', targetTable: 'consultations', targetId: visit.id, details: { patient: p.full_name, diagnosis, disposition: DISPOSITION[status] } })
      onSaved(status)
    } catch (e) {
      notifyError('Error: ' + e.message)
    } finally { setSaving(false) }
  }

  const earlier = previous.filter((c) => c.visit_id === visit.id)
  const background = lastBackground(previous)
  const chronic = Array.isArray(p.chronic_conditions) ? p.chronic_conditions : String(p.chronic_conditions || '').split(/[,;]/)
  const team = form.speciality ? doctors.filter((d) => d.speciality === form.speciality).sort((a, b) => onShift(b) - onShift(a)) : []
  const pill = { fontSize: 12, fontWeight: 600, padding: '4px 10px', borderRadius: 999, cursor: 'pointer', border: '1px solid #D0D5DD', background: '#fff', color: '#344054', fontFamily: 'inherit' }
  const field = (id, label, node) => <div style={{ marginBottom: 12, minWidth: 0 }}><label htmlFor={id} style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#475467', marginBottom: 4 }}>{label}</label>{node}</div>
  const two = { display: 'grid', gridTemplateColumns: phone ? '1fr' : '1fr 1fr', columnGap: 14 }
  const next = [
    ['Lab', 'Lab Tests', '#A32D2D', '#FCEBEB', !canLab, 'Only doctors can order lab tests'],
    ['Pharmacy', 'Pharmacy', '#085041', '#E1F5EE'],
    ['Admitted', 'Admit to Ward', '#3B6D11', '#EAF3DE', !canAdmit, 'Only doctors and nurses can process admissions'],
    ['Completed', 'Completed (Go Home)', '#344054', '#F2F4F7'],
  ]

  return (
    <div style={phone ? { ...s.overlay, padding: '12px 12px 76px' } : s.overlay} onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Doctor Assessment" style={{ ...s.modal, maxWidth: 920, ...(phone ? { maxHeight: '100%' } : {}) }} onClick={(e) => e.stopPropagation()}>
        <div style={{ ...s.modalHeader, padding: '14px 20px', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={phone ? { ...s.modalTitle, fontSize: 16 } : s.modalTitle}>Doctor Assessment</h2>
            <p style={{ margin: '3px 0 0', fontSize: 13, color: '#667085' }}>{[p.full_name, p.age && `${p.age} y`, p.gender, visit.visit_number].filter(Boolean).join(' · ')}</p>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
            {onOpenFull && <button type="button" style={pill} onClick={openFull} title="Prescriptions, lab orders and referrals. Your notes go with you.">Full consultation</button>}
            <button type="button" style={s.closeBtn} onClick={close} aria-label="Close" title="Close">✕</button>
          </div>
        </div>

        {!allowed ? <div role="alert" style={{ margin: 20, padding: 16, background: '#FEF3F2', color: '#B42318', borderRadius: 10, fontWeight: 700 }}>This record is confidential. Open it again and give a reason to continue.</div>
          : !ready ? <div style={{ padding: 24, color: '#667085', fontSize: 13 }}>Loading…</div> : (
          <>
            <div style={{ ...s.modalBody, padding: '14px 20px' }}>
              {p.allergies && !/^\s*(nil|none|nkda|no known)/i.test(p.allergies) && <div style={{ background: '#FEF3F2', borderRadius: 8, padding: '7px 12px', marginBottom: 12, fontSize: 12.5, color: '#B42318' }}><b>Allergies:</b> {p.allergies}</div>}
              <div style={two}>
                {field('da-spec', 'Speciality', (
                  <select id="da-spec" style={s.input} value={form.speciality} onChange={(e) => set({ speciality: e.target.value })}>
                    <option value="">-- Select --</option>
                    {[...new Set([...departmentOptions, form.speciality].filter(Boolean))].map((x) => <option key={x}>{x}</option>)}
                  </select>))}
                {field('da-doctor', 'Doctor Name *', <input id="da-doctor" style={s.input} placeholder="Dr. ..." value={form.doctor_name} onChange={(e) => set({ doctor_name: e.target.value })} />)}
              </div>
              {team.length > 0 && (
                <div role="group" aria-label="Doctors in this speciality" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                  {team.map((d) => {
                    const on = form.doctor_name === d.full_name
                    return <button key={d.id} type="button" aria-pressed={on} onClick={() => set({ doctor_name: d.full_name })} style={{ ...pill, ...(on ? { borderColor: '#0F6E56', background: '#E1F5EE', color: '#0F6E56' } : {}) }}>Dr. {d.full_name} · {onShift(d) ? 'on shift' : 'off duty'}</button>
                  })}
                </div>
              )}

              {earlier.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#475467' }}>Already written this visit</div>
                  {earlier.map((c) => <div key={c.id}><div style={{ fontSize: 12.5, color: '#101828', marginTop: 4 }}><b>{c.diagnosis || 'Not yet diagnosed'}</b> · Dr. {String(c.doctor_name || '').replace(/^dr\.?\s*/i, '')}</div><ClerkingView history={c.history} exam={c.examination_findings} plan={c.treatment_plan} /></div>)}
                </div>
              )}

              <ClerkingPaste onSplit={(note) => setForm((f) => addNoteToForm(f, note))}>
                {background && <button type="button" style={pill} title="Fills only the empty boxes. Check them with the patient." onClick={() => setForm((f) => ({ ...f, history: fillBackground(f.history, background) }))}>Bring background from last visit</button>}
              </ClerkingPaste>
              {field('da-complaint', 'Presenting Complaint', <input id="da-complaint" style={s.input} value={form.presenting_complaint} onChange={(e) => set({ presenting_complaint: e.target.value })} />)}
              <ClerkingSections group="history" startOpen patient={p} suggestions={{ past: chronic.map((x) => String(x).trim()).filter(Boolean) }} value={form.history} onChange={(text) => set({ history: text })} />
              <ClerkingSections group="exam" patient={p} value={form.examination_findings} onChange={(text) => set({ examination_findings: text })} />
              <div style={two}>
                {field('da-diagnosis', 'Diagnosis', <input id="da-diagnosis" style={{ ...s.input, fontWeight: 600 }} placeholder="e.g. Malaria, Pneumonia, UTI..." value={form.diagnosis} onChange={(e) => set({ diagnosis: e.target.value })} />)}
                {field('da-icd', 'ICD-10 code (search)', <DiagnosisPicker id="da-icd" inputStyle={s.input} code={form.icd_code} description={form.icd10_description}
                  onPick={(row) => setForm((f) => ({ ...f, icd_code: row.code, icd10_code: row.code, icd10_description: row.description, diagnosis: f.diagnosis.trim() ? f.diagnosis : row.description }))} />)}
              </div>
              <ClerkingSections group="plan" value={form.treatment_plan} onChange={(text) => set({ treatment_plan: text })} />
            </div>

            <div style={{ padding: '10px 20px 14px', borderTop: '1px solid #EAECF0' }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: '#475467', marginBottom: 6 }}>Save and send patient to</div>
              <div role="group" aria-label="Send patient to" style={{ display: 'grid', gridTemplateColumns: phone ? '1fr 1fr' : 'repeat(4, 1fr)', gap: 8 }}>
                {next.map(([status, label, color, bg, off, why]) => (
                  <button key={status} type="button" disabled={saving || off} title={off ? why : undefined} onClick={() => send(status)}
                    style={{ padding: '10px 8px', border: `1px solid ${bg}`, borderRadius: 8, background: bg, color, fontWeight: 700, fontSize: 13, fontFamily: 'inherit', cursor: saving || off ? 'not-allowed' : 'pointer', opacity: saving || off ? 0.5 : 1 }}>{label}</button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
