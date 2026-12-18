// Side panel for the live queue: opens when a row is clicked. Shows who the patient is, alerts, the latest bedside
// vitals for this visit (or "not taken yet"), today's journey and the next step, without leaving the queue.
import { useEffect, useState } from 'react'
import supabase from '../../supabase'

const fmtTime = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')
const n = (x) => (x === null || x === undefined || x === '' ? null : Number(x))

/** Which vitals are out of range: [value text, label, abnormal]. */
export function vitalTiles(vt = {}) {
  const sugar = n(vt.blood_sugar), pulse = n(vt.pulse_bpm), rr = n(vt.respiratory_rate), sys = n(vt.bp_systolic), dia = n(vt.bp_diastolic)
  const temp = n(vt.temperature_c), spo2 = n(vt.oxygen_sat)
  const meterHi = sugar == null && /\bHI\b/.test(String(vt.notes || ''))
  const tiles = [
    [meterHi ? 'HI' : sugar == null ? '—' : sugar > 33.3 ? 'HI' : String(sugar), 'Blood sugar', meterHi || (sugar != null && (sugar < 4 || sugar > 11))],
    [pulse ?? '—', 'Pulse', pulse != null && (pulse < 50 || pulse > 110)],
    [rr ?? '—', 'Resp. rate', rr != null && (rr < 10 || rr > 24)],
    [sys == null ? '—' : `${sys}/${dia ?? '—'}`, 'BP', sys != null && (sys < 90 || sys >= 180)],
    [temp ?? '—', 'Temp °C', temp != null && (temp < 35.5 || temp >= 38)],
    [spo2 == null ? '—' : `${spo2}%`, 'SpO₂', spo2 != null && spo2 < 92],
  ]
  return tiles
}

export default function QueuePanel({ visit, hospitalId, warnings, waitText, stageLabel, payer, stepLabel, canStep, onStep, onOpen, onChronic, canChronic, hasChronic, onClose }) {
  const [vitals, setVitals] = useState(undefined)
  const p = visit.patients || {}
  useEffect(() => {
    let live = true
    setVitals(undefined)
    let q = supabase.from('vitals').select('*').eq('visit_id', visit.id)
    if (hospitalId) q = q.eq('hospital_id', hospitalId)
    q.order('recorded_at', { ascending: false }).limit(1).then(({ data }) => { if (live) setVitals((data || [])[0] || null) }, () => live && setVitals(null))
    return () => { live = false }
  }, [visit.id, hospitalId])

  const emerg = visit.priority === 'Emergency'
  const step = stepLabel(visit.status)
  const btn = { fontSize: 12.5, fontWeight: 600, padding: '7px 8px', borderRadius: 8, cursor: 'pointer', border: '1px solid #D0D5DD', background: '#fff', color: '#344054' }
  const head = { fontSize: 11, fontWeight: 700, color: '#0F6E56', textTransform: 'uppercase', letterSpacing: '.03em', margin: '18px 0 8px' }
  const allergies = p.allergies && !/^none/i.test(String(p.allergies).trim()) ? p.allergies : null
  const kin = p.next_of_kin_name ? `${p.next_of_kin_name}${p.next_of_kin_relationship ? ` (${String(p.next_of_kin_relationship).toLowerCase()})` : ''}${p.next_of_kin_phone ? ` · ${p.next_of_kin_phone}` : ''}` : ''

  return (
    <aside aria-label="Patient details" style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'hidden', position: 'sticky', top: 8, alignSelf: 'start' }}>
      <div style={{ padding: '14px 20px', background: emerg ? '#FEF3F2' : '#F9FAFB', borderBottom: '1px solid #EAECF0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 800, color: emerg ? '#B42318' : '#475467', textTransform: 'uppercase' }}>
            {[emerg ? 'Emergency' : visit.priority !== 'Normal' && visit.priority, `with ${stageLabel}`, waitText].filter(Boolean).join(' · ')}</span>
          <button type="button" aria-label="Close" onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 16, color: '#667085', lineHeight: 1 }}>×</button>
        </div>
        <div style={{ fontSize: 19, fontWeight: 800, color: '#101828', margin: '2px 0' }}>{p.full_name || 'Patient'}</div>
        <div style={{ fontSize: 12, color: '#475467' }}>{[p.age && `${p.age} y`, p.gender, visit.visit_number, payer].filter(Boolean).join(' · ')}</div>
        {kin && <div style={{ fontSize: 12, color: '#475467' }}>{Number(p.age) < 18 ? 'Guardian' : 'Next of kin'}: {kin}</div>}
      </div>

      <div style={{ padding: '6px 20px 20px' }}>
        {(visit.chief_complaint || warnings.length > 0) && (
          <div style={{ marginTop: 10, background: '#FEF3F2', border: '1px solid #FECDCA', borderRadius: 8, padding: '7px 10px', fontSize: 12.5, color: '#912018' }}>
            {visit.chief_complaint && <div><b>Complaint:</b> {visit.chief_complaint}</div>}
            {warnings.length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>{warnings.map(([t, c]) => <b key={t} style={{ color: c, fontSize: 12 }}>{t}</b>)}</div>}
          </div>
        )}
        <div style={{ marginTop: 8, background: allergies ? '#FEF3F2' : '#F0F7F4', borderRadius: 8, padding: '6px 10px', fontSize: 12.5, color: allergies ? '#B42318' : '#344054' }}>
          <b>Allergies:</b> {allergies || 'none known'}
        </div>

        <div style={head}>Bedside vitals {vitals?.recorded_at && <span style={{ color: '#667085', fontWeight: 600, textTransform: 'none' }}>· {fmtTime(vitals.recorded_at)}</span>}</div>
        {vitals === undefined && <div style={{ fontSize: 12, color: '#667085' }}>Loading…</div>}
        {vitals === null && <div style={{ fontSize: 12.5, color: '#667085', background: '#F9FAFB', borderRadius: 8, padding: '8px 10px' }}>Not taken yet for this visit.</div>}
        {vitals && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
            {vitalTiles(vitals).map(([val, lab, bad]) => (
              <div key={lab} style={{ border: `1px solid ${bad ? '#FECDCA' : '#EAECF0'}`, background: bad ? '#FEF3F2' : '#fff', borderRadius: 8, padding: '9px 12px' }}>
                <div style={{ fontSize: 19, fontWeight: 800, color: bad ? '#B42318' : '#101828' }}>{val}</div>
                <div style={{ fontSize: 12, color: '#667085' }}>{lab}</div>
              </div>
            ))}
          </div>
        )}
        {vitals?.notes && <div style={{ fontSize: 12, color: '#475467', marginTop: 6 }}>{vitals.notes}</div>}

        <div style={head}>Journey today</div>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#344054', lineHeight: 1.6 }}>
          <li>{fmtTime(visit.created_at)} Registered as {visit.visit_type || 'OPD'}</li>
          {vitals && <li>{fmtTime(vitals.recorded_at)} Vitals taken{vitals.recorded_by ? ` by ${vitals.recorded_by}` : ''}</li>}
          {visit.assigned_doctor_name && <li>Seen by Dr. {String(visit.assigned_doctor_name).replace(/^dr\.?\s*/i, '')}</li>}
          <li><b>Now: {stageLabel}</b></li>
        </ol>

        {step && canStep(visit.status) && (
          <button type="button" onClick={() => onStep(visit)} style={{ ...btn, width: '100%', marginTop: 12, padding: '9px', background: '#0F6E56', borderColor: '#0F6E56', color: '#fff', fontWeight: 700 }}>{step}</button>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 8 }}>
          {canChronic && hasChronic(p) && <button type="button" style={btn} onClick={() => onChronic(p, visit)}>Chronic record</button>}
          <button type="button" style={btn} onClick={() => onOpen(visit)}>Full profile</button>
        </div>
      </div>
    </aside>
  )
}
