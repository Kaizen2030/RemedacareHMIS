// Settings → Patient portal: switch the portal on for this facility, choose what patients see, and review sign-ins.
import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import supabase from '../../supabase'
import { portalUrl } from '../patients/NetworkTools'
import { C, Chip, s } from '../ncd/ui'

const DEFAULT_SENSITIVE = ['hiv', 'viral load', 'cd4', 'pregnancy', 'hcg', 'hepatitis b', 'hbsag', 'syphilis', 'vdrl', 'genexpert', 'psa']
const EVENT = { code_sms: 'Code sent by SMS', code_reception: 'Code given at reception', code_wrong: 'Wrong code', code_unknown_phone: 'Unknown number', signed_in: 'Signed in', viewed: 'Viewed record', appointment_requested: 'Requested appointment', appointment_cancelled: 'Cancelled appointment' }

export default function SettingsPortal({ hospitalId }) {
  const [cfg, setCfg] = useState(null)
  const [events, setEvents] = useState([])
  const [requests, setRequests] = useState([])
  const [homeReadings, setHomeReadings] = useState([])
  const [err, setErr] = useState('')
  const [requestErr, setRequestErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busyRequest, setBusyRequest] = useState('')

  const load = useCallback(async () => {
    const [c, e] = await Promise.all([
      supabase.from('portal_settings').select('*').eq('hospital_id', hospitalId).maybeSingle(),
      supabase.from('portal_events').select('*').eq('hospital_id', hospitalId).order('created_at', { ascending: false }).limit(100),
    ])
    if (c.error) setErr(/does not exist|schema cache/i.test(c.error.message) ? 'Not installed yet. Run docs/sql/17_patient_portal_and_networks.sql in Supabase.' : c.error.message)
    setCfg(c.data || { hospital_id: hospitalId, enabled: false, show_results: true, allow_requests: true, sensitive_tests: DEFAULT_SENSITIVE, sensitive_conditions: ['hiv', 'tb', 'mental'], welcome_note: '' })
    setEvents(e.data || [])
    const { data: pending, error: requestLoadError } = await supabase.from('portal_requests').select('*').eq('hospital_id', hospitalId).eq('status', 'pending').order('created_at', { ascending: false }).limit(100)
    if (requestLoadError) {
      setRequests([])
      setRequestErr(/does not exist|schema cache/i.test(requestLoadError.message) ? 'Run docs/sql/18_patient_portal_v2.sql in Supabase to enable portal requests.' : requestLoadError.message)
      return
    }
    const ids = [...new Set((pending || []).map((r) => r.patient_id).filter(Boolean))]
    const { data: patients } = ids.length ? await supabase.from('patients').select('id, full_name, phone, patient_number').in('id', ids) : { data: [] }
    const byId = Object.fromEntries((patients || []).map((p) => [String(p.id), p]))
    const withPatient = await Promise.all((pending || []).map(async (r) => {
      const { data: signed } = r.kind === 'photo' && r.payload?.path
        ? await supabase.storage.from('portal-photos').createSignedUrl(r.payload.path, 900)
        : { data: null }
      return { ...r, patient: byId[String(r.patient_id)], photoUrl: signed?.signedUrl || '' }
    }))
    setRequests(withPatient)
    setRequestErr('')
    const { data: readings, error: readingsError } = await supabase.from('portal_readings').select('*').eq('hospital_id', hospitalId).order('taken_at', { ascending: false }).limit(100)
    if (readingsError) { setHomeReadings([]); return }
    const readingPatientIds = [...new Set((readings || []).map((r) => r.patient_id).filter(Boolean))]
    const { data: readingPatients } = readingPatientIds.length ? await supabase.from('patients').select('id, full_name, patient_number').in('id', readingPatientIds) : { data: [] }
    const readingById = Object.fromEntries((readingPatients || []).map((p) => [String(p.id), p]))
    setHomeReadings((readings || []).map((r) => ({ ...r, patient: readingById[String(r.patient_id)] })))
  }, [hospitalId])
  useEffect(() => { if (hospitalId) void load() }, [hospitalId, load])

  async function save(next) {
    setErr(''); setMsg('')
    const row = { ...next, hospital_id: hospitalId, sensitive_tests: (next.sensitive_tests || []).map((x) => String(x).trim().toLowerCase()).filter(Boolean), sensitive_conditions: (next.sensitive_conditions || ['hiv', 'tb', 'mental']).map((x) => String(x).trim().toLowerCase()).filter(Boolean), welcome_note: next.welcome_note || null }
    delete row.updated_at; delete row.updated_by
    const { error } = await supabase.from('portal_settings').upsert(row, { onConflict: 'hospital_id' })
    if (error) setErr(/row-level|permission/i.test(error.message) ? 'Only administrators can change the portal.' : error.message)
    else { setCfg(row); setMsg('Saved.') }
  }

  async function decideRequest(request, decision) {
    setRequestErr(''); setBusyRequest(request.id)
    const { error } = await supabase.rpc('portal_request_decide', { p_id: request.id, p_decision: decision, p_note: null })
    setBusyRequest('')
    if (error) { setRequestErr(error.message); return }
    await load()
  }

  async function reviewReading(reading) {
    setRequestErr('')
    const { error } = await supabase.rpc('portal_reading_review', { p_id: reading.id })
    if (error) { setRequestErr(error.message); return }
    await load()
  }
  if (!cfg) return null
  const url = portalUrl()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {err && <div role="alert" style={s.err}>{err}</div>}
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      <div style={s.card}>
        <h2 style={s.h2}>Patient portal <Chip tone={cfg.enabled ? 'green' : 'gray'}>{cfg.enabled ? 'On' : 'Off'}</Chip></h2>
        <p style={{ ...s.sub, marginTop: -6 }}>Patients sign in on their phone with the number they registered with and a 6-digit code (by SMS, or printed at reception from the patient's record). They see their upcoming appointments, released results, medicines, immunisations and what they owe, and can request or cancel appointments. Payments stay at the cashier. Patients marked confidential never appear in the portal.</p>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ background: '#fff', padding: 8, borderRadius: 8, border: `1px solid ${C.border}` }}><QRCodeSVG value={url} size={110} /></div>
          <div style={{ fontSize: 13 }}>
            <div><b>Portal address:</b> <code>{url}</code></div>
            <div style={s.sub}>Print the QR code for the waiting area. SMS codes need the Africa's Talking secrets (AT_USERNAME, AT_API_KEY) on the server; reception codes work without them.</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 14 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, fontWeight: 700 }}><input type="checkbox" checked={cfg.enabled} onChange={(e) => save({ ...cfg, enabled: e.target.checked })} />Portal on for this facility</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.show_results} onChange={(e) => save({ ...cfg, show_results: e.target.checked })} />Show completed test results</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.allow_requests} onChange={(e) => save({ ...cfg, allow_requests: e.target.checked })} />Accept appointment requests (they go to Appointments → Waiting list)</label>
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 10 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.show_maternal !== false} onChange={(e) => save({ ...cfg, show_maternal: e.target.checked })} />Show maternal and postnatal information</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.show_chronic !== false} onChange={(e) => save({ ...cfg, show_chronic: e.target.checked })} />Show chronic care information</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.allow_profile_edits !== false} onChange={(e) => save({ ...cfg, allow_profile_edits: e.target.checked })} />Accept profile change requests</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.allow_photos !== false} onChange={(e) => save({ ...cfg, allow_photos: e.target.checked })} />Accept profile photos for review</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={cfg.allow_readings !== false} onChange={(e) => save({ ...cfg, allow_readings: e.target.checked })} />Allow patients to submit home readings</label>
        </div>
        <div style={{ ...s.grid(260), marginTop: 12 }}>
          <div><label style={s.label} htmlFor="pp-sens">Never release these tests online (comma-separated)</label>
            <textarea id="pp-sens" style={{ ...s.input, minHeight: 60 }} value={(cfg.sensitive_tests || []).join(', ')} onChange={(e) => setCfg({ ...cfg, sensitive_tests: e.target.value.split(',') })} />
            <div style={s.sub}>Matching results show "Please discuss this result with your clinician".</div></div>
          <div><label style={s.label} htmlFor="pp-sensitive-conditions">Hide these chronic-care conditions from the portal and reminders</label>
            <textarea id="pp-sensitive-conditions" style={{ ...s.input, minHeight: 60 }} value={(cfg.sensitive_conditions || ['hiv', 'tb', 'mental']).join(', ')} onChange={(e) => setCfg({ ...cfg, sensitive_conditions: e.target.value.split(',') })} />
            <div style={s.sub}>Use condition codes or labels, separated by commas. Defaults hide HIV, TB and mental health.</div></div>
          <div><label style={s.label} htmlFor="pp-note">Message shown to patients (optional)</label>
            <textarea id="pp-note" style={{ ...s.input, minHeight: 60 }} maxLength={300} value={cfg.welcome_note || ''} onChange={(e) => setCfg({ ...cfg, welcome_note: e.target.value })} placeholder="e.g. Clinic closed on 12 December" /></div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}><button type="button" style={{ ...s.btn, ...s.pri }} onClick={() => save(cfg)}>Save</button></div>
      </div>

      <div style={s.card}>
        <h2 style={s.h2}>Patient requests <Chip tone={requests.length ? 'blue' : 'gray'}>{requests.length} pending</Chip></h2>
        {requestErr && <div role="alert" style={s.err}>{requestErr}</div>}
        {requests.length === 0 && !requestErr && <div style={s.sub}>No pending patient requests.</div>}
        <div style={{ display: 'grid', gap: 10 }}>
          {requests.map((r) => {
            const patient = r.patient || {}
            const label = { profile_change: 'Profile change', photo: 'Profile photo', refill: 'Medicine refill', message: 'Record issue / message' }[r.kind] || r.kind
            const decision = ['profile_change', 'photo'].includes(r.kind) ? 'approved' : 'done'
            return <div key={r.id} style={{ border: `1px solid ${C.border}`, borderRadius: 10, padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div><b>{label}</b><div style={s.sub}>{patient.full_name || 'Patient'} · {patient.patient_number || ''} · {patient.phone || ''} · {new Date(r.created_at).toLocaleString('en-KE')}</div></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" style={s.btn} disabled={busyRequest === r.id} onClick={() => decideRequest(r, 'rejected')}>{busyRequest === r.id ? 'Saving…' : 'Reject'}</button>
                  <button type="button" style={{ ...s.btn, ...s.pri }} disabled={busyRequest === r.id} onClick={() => decideRequest(r, decision)}>{r.kind === 'profile_change' ? 'Approve changes' : r.kind === 'photo' ? 'Approve photo' : 'Mark done'}</button>
                </div>
              </div>
              {r.kind === 'profile_change' && <pre style={{ whiteSpace: 'pre-wrap', font: 'inherit', fontSize: 13, marginBottom: 0 }}>{JSON.stringify(r.payload?.changes || {}, null, 2)}</pre>}
              {r.kind === 'photo' && r.photoUrl && <img src={r.photoUrl} alt={`Photo submitted by ${patient.full_name || 'patient'}`} style={{ display: 'block', maxWidth: 180, maxHeight: 180, objectFit: 'cover', borderRadius: 8, marginTop: 10 }} />}
              {r.kind === 'refill' && <div style={{ marginTop: 8, fontSize: 13 }}>{r.payload?.condition || 'Medicine'}{r.payload?.note ? ` · ${r.payload.note}` : ''}</div>}
              {r.kind === 'message' && <div style={{ marginTop: 8, fontSize: 13 }}>{r.payload?.text || ''}</div>}
            </div>
          })}
        </div>
      </div>

      <div style={s.card}>
        <h2 style={s.h2}>Patient home readings</h2>
        <div style={{ overflowX: 'auto', maxHeight: 320 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr>{['When', 'Patient', 'Readings', 'Review'].map((h) => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
            <tbody>{homeReadings.map((r) => (
              <tr key={r.id}>
                <td style={s.td}>{new Date(r.taken_at).toLocaleString('en-KE')}</td>
                <td style={s.td}>{r.patient?.full_name || 'Patient'}<div style={s.sub}>{r.patient?.patient_number || ''}</div></td>
                <td style={s.td}>{Object.entries(r.readings || {}).map(([k, v]) => `${k.replaceAll('_', ' ')}: ${v}`).join(' · ')}</td>
                <td style={s.td}>{r.reviewed_at ? `Reviewed ${new Date(r.reviewed_at).toLocaleDateString('en-KE')}` : <button type="button" style={s.btn} onClick={() => reviewReading(r)}>Mark reviewed</button>}</td>
              </tr>
            ))}</tbody>
          </table>
          {homeReadings.length === 0 && <div style={{ ...s.sub, padding: 12 }}>No home readings submitted.</div>}
        </div>
      </div>

      <div style={s.card}>
        <h2 style={s.h2}>Portal activity</h2>
        <div style={{ overflowX: 'auto', maxHeight: 380 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead><tr>{['When', 'Phone', 'What'].map((h) => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
            <tbody>{events.map((e) => (
              <tr key={e.id}>
                <td style={s.td}>{new Date(e.created_at).toLocaleString('en-KE')}</td>
                <td style={s.td}>{e.phone ? `07…${String(e.phone).slice(-3)}` : '—'}</td>
                <td style={s.td}><Chip tone={e.event === 'code_wrong' ? 'red' : 'gray'}>{EVENT[e.event] || e.event}</Chip></td>
              </tr>
            ))}</tbody>
          </table>
          {events.length === 0 && <div style={{ ...s.sub, padding: 12 }}>No portal activity yet.</div>}
        </div>
      </div>
    </div>
  )
}
