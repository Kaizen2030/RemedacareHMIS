// "Pays by" for one visit. Any department can ask the patient and change it; it is saved on the visit,
// so every bill made after that (lab, pharmacy, procedures…) goes to the same payer:
// SHA or an insurer is billed there, Cash / M-Pesa goes to the cashier first.
import { useEffect, useState } from 'react'
import { useInsurers } from '../utils/insurers'
import supabase from '../supabase'
import { visitPayer } from '../utils/payer'
import { isSelfPayMethod } from '../utils/payments/invoices'

const BASE = ['Cash', 'M-Pesa', 'SHA', 'Credit']

export function payModeOptions(current, patient) {
  const insurer = String(patient?.insurer || patient?.insurer_name || patient?.insurance || '').trim()
  const list = [...BASE]
  if (insurer && !/^sha\b/i.test(insurer)) list.splice(3, 0, insurer)
  if (current && !list.includes(current)) list.unshift(current)
  return list
}

export default function PayModePicker({ visit, patient, hospitalId, onChange, compact = false }) {
  const [picked, setPicked] = useState(null)
  const current = picked || visitPayer(visit, patient || visit?.patients)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const insurers = useInsurers(hospitalId || visit?.hospital_id)
  // only an id given (e.g. from a lab order): read what the visit says now
  const known = Boolean(visit?.admission_payment_method)
  useEffect(() => {
    if (!visit?.id || known) return undefined
    let live = true
    supabase.from('visits').select('admission_payment_method').eq('id', visit.id).maybeSingle()
      .then(({ data }) => { if (live && data?.admission_payment_method) setPicked((p) => p || data.admission_payment_method) }, () => {})
    return () => { live = false }
  }, [visit?.id, known])
  if (!visit?.id) return null
  const insured = !isSelfPayMethod(current) && !/^credit$/i.test(current)
  const change = async (value) => {
    if (!value || value === current) return
    setBusy(true); setErr('')
    let q = supabase.from('visits').update({ admission_payment_method: value }).eq('id', visit.id)
    if (hospitalId) q = q.eq('hospital_id', hospitalId)
    const { error } = await q
    setBusy(false)
    if (error) { setErr('Not saved'); return }
    setPicked(value)
    window.dispatchEvent(new CustomEvent('remedacare:workflow_changed', { detail: { source: 'pay-mode', visit_id: visit.id } }))
    onChange?.(value)
  }
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#475467', fontWeight: 600, whiteSpace: 'nowrap' }}>
      {compact ? null : <span>{insured ? 'Billed to' : 'Pays by'}</span>}
      <select
        aria-label="Pays by"
        value={current}
        disabled={busy}
        onChange={(e) => change(e.target.value)}
        style={{ padding: '4px 8px', fontSize: 12, fontWeight: 700, borderRadius: 8, border: '1px solid #D0D5DD', background: insured ? '#EFF8FF' : '#fff', color: insured ? '#175CD3' : '#344054', cursor: 'pointer' }}
      >
        {payModeOptions(current, patient || visit?.patients).map((o) => <option key={o} value={o}>{o}</option>)}
        <optgroup label="Other insurers">
          {insurers.filter((name) => !payModeOptions(current, patient || visit?.patients).includes(name)).map((o) => <option key={o} value={o}>{o}</option>)}
        </optgroup>
      </select>
      {err && <span style={{ color: '#B42318' }}>{err}</span>}
    </label>
  )
}
