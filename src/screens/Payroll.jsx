import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useHospital } from '../context'
import { canAccessPayroll, resolveRole } from '../access'
import { colors as C, typography } from '../theme'
import supabase from '../supabase'
import { DEFAULT_RATES, kenyaPayslip, mergeRates } from '../utils/kenyaPayroll'
import { notifyError, notifySuccess } from '../notifications'
import PaginationBar, { paginateItems } from '../components/PaginationBar'

const s = {
  page: { background: C.bg, color: C.text, fontFamily: typography.fontFamily },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 12, marginBottom: 14, flexWrap: 'wrap' },
  controls: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  button: { border: 'none', borderRadius: 7, padding: '8px 12px', fontWeight: 700, fontSize: 12, cursor: 'pointer' },
  primary: { background: C.primary, color: '#fff' },
  secondary: { background: C.surface, color: C.text, border: `1px solid ${C.border}` },
  input: { border: `1px solid ${C.border}`, borderRadius: 7, padding: '8px 10px', fontSize: 12, background: C.surface, color: C.text },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', marginBottom: '14px' },
  stat: { background: C.surface, border: `1px solid ${C.border}`, borderRadius: '12px', padding: '10px 14px' },
  card: { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { padding: '9px 12px', textAlign: 'left', fontSize: 10, color: C.sub, textTransform: 'uppercase', letterSpacing: '.4px', borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' },
  td: { padding: '10px 12px', borderBottom: `1px solid ${C.border}`, fontSize: 12, verticalAlign: 'middle' },
}

const activeStatuses = new Set(['active'])
const money = (value) => `KES ${Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const currentPeriod = () => new Date().toISOString().slice(0, 7)
const statusStyle = (status) => status === 'Completed'
  ? { background: '#EAF5EF', color: '#0F6E56' }
  : status === 'Pending' ? { background: '#FFF3DC', color: '#A85F00' } : { background: '#EEF2FF', color: '#3854A8' }

export default function Payroll() {
  const { hospitalId, userRole } = useHospital()
  const [payPeriod, setPayPeriod] = useState(currentPeriod)
  const [staff, setStaff] = useState([])
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedRates, setSavedRates] = useState(null)   // { id, details } of the hospital's own rates
  const [showRates, setShowRates] = useState(false)
  const [rateForm, setRateForm] = useState(null)
  const [other, setOther] = useState({})               // staff id -> loans, SACCO, advances typed this period
  const [open, setOpen] = useState(null)               // staff id whose payslip is open
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)
  const canViewPayroll = canAccessPayroll(userRole)
  const isAdmin = resolveRole(userRole) === 'Admin'

  const load = useCallback(async () => {
    if (!hospitalId) { setStaff([]); setRecords([]); setLoading(false); return }
    setLoading(true)
    const [staffResult, payrollResult, ratesResult] = await Promise.all([
      supabase.from('staff').select('id, full_name, role, department, status, salary_kes').eq('hospital_id', hospitalId).order('full_name'),
      supabase.from('hospital_workflow_records').select('id, status, details, created_at').eq('hospital_id', hospitalId).eq('module_code', 'payroll').eq('details->>pay_period', payPeriod).order('created_at'),
      supabase.from('hospital_workflow_records').select('id, details, created_at').eq('hospital_id', hospitalId).eq('module_code', 'payroll_rates').order('created_at', { ascending: false }).limit(20),
    ])
    if (staffResult.error) notifyError(`Unable to load staff payroll data: ${staffResult.error.message}`)
    if (payrollResult.error) notifyError(`Unable to load payroll period: ${payrollResult.error.message}`)
    setStaff(staffResult.data || [])
    setRecords(payrollResult.data || [])
    // the newest rates that had started by the end of this pay period
    const periodEnd = `${payPeriod}-31`
    const usable = (ratesResult.data || []).filter((row) => String(row.details?.effective_from || '') <= periodEnd)
    setSavedRates(usable[0] || (ratesResult.data || [])[0] || null)
    setLoading(false)
  }, [hospitalId, payPeriod])

  useEffect(() => { void load() }, [load])

  const rates = useMemo(() => mergeRates(savedRates?.details), [savedRates])

  const rows = useMemo(() => {
    const byStaffId = new Map(records.map((record) => [String(record.details?.staff_id || ''), record]))
    return staff.filter((person) => activeStatuses.has(String(person.status || '').trim().toLowerCase())).map((person) => {
      const record = byStaffId.get(String(person.id))
      const stored = record?.details
      // a period already worked out keeps its own figures; an open draft or a new line is worked out now
      const keep = stored?.statutory && record.status !== 'Open'
      const slip = keep ? stored.statutory : kenyaPayslip(stored ? stored.gross_pay : person.salary_kes, { other: other[person.id] ?? stored?.other_deductions ?? 0, rates })
      return { person, record, slip, grossPay: slip.gross, deductions: slip.deductions, netPay: slip.net }
    })
  }, [staff, records, other, rates])

  const eligible = rows.filter((row) => row.grossPay > 0)
  const missing = eligible.filter((row) => !row.record)
  const sum = (key) => eligible.reduce((total, row) => total + Number(key(row.slip) || 0), 0)
  const totals = { gross: sum((x) => x.gross), paye: sum((x) => x.paye), nssf: sum((x) => x.nssf), shif: sum((x) => x.shif), housing: sum((x) => x.housing), net: sum((x) => x.net), employer: sum((x) => x.employer?.total) }
  const draftCount = records.filter((record) => record.status === 'Open').length
  const pendingCount = records.filter((record) => record.status === 'Pending').length
  const shown = paginateItems(eligible, page, pageSize)

  const detailsFor = (person, slip) => ({
    staff_id: person.id, employee_name: person.full_name, pay_period: payPeriod, gross_pay: slip.gross, deductions: slip.deductions, net_pay: slip.net,
    other_deductions: slip.other, statutory: slip,
  })

  async function generateDrafts() {
    if (!hospitalId || missing.length === 0) return
    setSaving(true)
    const payload = missing.map(({ person, slip }) => ({
      hospital_id: hospitalId, module_code: 'payroll', title: `${person.full_name} payroll ${payPeriod}`, status: 'Open', details: detailsFor(person, slip),
    }))
    const { error } = await supabase.from('hospital_workflow_records').insert(payload)
    setSaving(false)
    if (error) return notifyError(`Could not create payroll drafts: ${error.message}`)
    await load()
  }

  // open drafts take the figures on screen (new rates, loans typed in) before they are submitted
  async function refreshDrafts() {
    const openRows = eligible.filter((row) => row.record?.status === 'Open')
    if (!openRows.length) return true
    for (const { person, record, slip } of openRows) {
      const { error } = await supabase.from('hospital_workflow_records').update({ details: { ...record.details, ...detailsFor(person, slip) } }).eq('hospital_id', hospitalId).eq('id', record.id)
      if (error) { notifyError(`Could not update ${person.full_name}: ${error.message}`); return false }
    }
    return true
  }

  async function changeStatus(from, to) {
    const ids = records.filter((record) => record.status === from).map((record) => record.id)
    if (ids.length === 0) return
    setSaving(true)
    if (from === 'Open' && !(await refreshDrafts())) { setSaving(false); return }
    const { error } = await supabase.from('hospital_workflow_records').update({ status: to }).eq('hospital_id', hospitalId).in('id', ids)
    setSaving(false)
    if (error) return notifyError(`Could not update payroll period: ${error.message}`)
    await load()
  }

  async function saveRates() {
    const r = rateForm
    const num = (v) => Number(v)
    const details = {
      ...DEFAULT_RATES, effective_from: r.effective_from,
      nssf_rate: num(r.nssf_rate) / 100, nssf_lower_limit: num(r.nssf_lower_limit), nssf_upper_limit: num(r.nssf_upper_limit),
      shif_rate: num(r.shif_rate) / 100, shif_minimum: num(r.shif_minimum), housing_rate: num(r.housing_rate) / 100, personal_relief: num(r.personal_relief),
      paye_bands: String(r.paye_bands).split(/\n|;/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const [upper, rate] = line.split(/[@,]/).map((x) => x.trim())
        return [/^(above|over|rest|-)?$/i.test(upper) ? null : Number(String(upper).replace(/[^0-9.]/g, '')), Number(String(rate).replace('%', '')) / 100]
      }),
    }
    if (!details.effective_from || [details.nssf_rate, details.shif_rate, details.housing_rate, details.personal_relief].some((v) => !Number.isFinite(v) || v < 0)
      || details.paye_bands.some(([u, rate]) => (u != null && !Number.isFinite(u)) || !Number.isFinite(rate)) || details.paye_bands[details.paye_bands.length - 1][0] != null) {
      return notifyError('Check the rates: every number filled in, and the last PAYE band written as "above @ rate".')
    }
    setSaving(true)
    const { error } = await supabase.from('hospital_workflow_records').insert({ hospital_id: hospitalId, module_code: 'payroll_rates', title: `Statutory rates from ${details.effective_from}`, status: 'Completed', details })
    setSaving(false)
    if (error) return notifyError(`Could not save the rates: ${error.message}`)
    notifySuccess(`Rates from ${details.effective_from} saved. Open drafts use them; submitted periods keep theirs.`)
    setShowRates(false)
    await load()
  }

  function startRates() {
    setRateForm({
      effective_from: new Date().toISOString().slice(0, 10),
      nssf_rate: +(rates.nssf_rate * 100).toFixed(3), nssf_lower_limit: rates.nssf_lower_limit, nssf_upper_limit: rates.nssf_upper_limit,
      shif_rate: +(rates.shif_rate * 100).toFixed(3), shif_minimum: rates.shif_minimum, housing_rate: +(rates.housing_rate * 100).toFixed(3), personal_relief: rates.personal_relief,
      paye_bands: rates.paye_bands.map(([u, rate]) => `${u == null ? 'above' : u} @ ${+(rate * 100).toFixed(3)}%`).join('\n'),
    })
    setShowRates(true)
  }

  if (!canViewPayroll) return null
  const label = { color: C.sub, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.4px' }
  const heads = ['Staff', 'Gross', 'NSSF', 'SHIF', 'Housing', 'PAYE', 'Loans / other', 'Net', 'Status']
  const editable = (record) => isAdmin && (!record || record.status === 'Open')
  return <section style={s.page} aria-label="Payroll">
    <div style={s.header}>
      <div><h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Payroll</h2><div style={{ color: C.sub, fontSize: 12, marginTop: 4 }}>NSSF, SHIF, housing levy and PAYE worked out for each person (rates from {rates.effective_from}). Type loans or SACCO before submitting.</div></div>
      <div style={s.controls}>
        <input aria-label="Pay period" type="month" value={payPeriod} onChange={(event) => { setPayPeriod(event.target.value); setOther({}); setPage(1) }} style={s.input} />
        {isAdmin && <button type="button" style={{ ...s.button, ...s.secondary }} onClick={() => (showRates ? setShowRates(false) : startRates())}>Statutory rates</button>}
        <button type="button" style={{ ...s.button, ...s.secondary }} disabled={saving || draftCount === 0} onClick={() => changeStatus('Open', 'Pending')}>Submit drafts</button>
        {isAdmin && <button type="button" style={{ ...s.button, ...s.primary }} disabled={saving || pendingCount === 0} onClick={() => changeStatus('Pending', 'Completed')}>Approve period</button>}
        <button type="button" style={{ ...s.button, ...s.primary }} disabled={saving || missing.length === 0} onClick={generateDrafts}>Generate drafts</button>
      </div>
    </div>
    {showRates && rateForm && <div style={{ ...s.card, padding: 14, marginBottom: 14 }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>Statutory rates</div>
      <div style={{ color: C.sub, fontSize: 12, marginBottom: 10 }}>Change these only when KRA, NSSF or SHA change the law. They apply from the date you set; periods already submitted keep their figures.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {[['effective_from', 'Starts on', 'date'], ['nssf_rate', 'NSSF %'], ['nssf_lower_limit', 'NSSF Tier I limit'], ['nssf_upper_limit', 'NSSF upper limit'], ['shif_rate', 'SHIF %'], ['shif_minimum', 'SHIF minimum'], ['housing_rate', 'Housing levy %'], ['personal_relief', 'Personal relief']].map(([key, text, type]) => (
          <label key={key} style={{ display: 'grid', gap: 4 }}><span style={label}>{text}</span>
            <input type={type || 'number'} step="any" value={rateForm[key]} onChange={(event) => setRateForm((f) => ({ ...f, [key]: event.target.value }))} style={s.input} /></label>
        ))}
        <label style={{ display: 'grid', gap: 4, gridColumn: '1 / -1' }}><span style={label}>PAYE bands, monthly (one per line: up to @ rate)</span>
          <textarea rows={5} value={rateForm.paye_bands} onChange={(event) => setRateForm((f) => ({ ...f, paye_bands: event.target.value }))} style={{ ...s.input, fontFamily: 'monospace' }} /></label>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button type="button" style={{ ...s.button, ...s.primary }} disabled={saving} onClick={saveRates}>Save rates</button>
        <button type="button" style={{ ...s.button, ...s.secondary }} onClick={() => setShowRates(false)}>Cancel</button>
      </div>
    </div>}
    <div style={s.stats}>
      {[['Staff', eligible.length], ['Gross pay', money(totals.gross)], ['PAYE to KRA', money(totals.paye)], ['NSSF (staff + employer)', money(totals.nssf * 2)], ['SHIF to SHA', money(totals.shif)], ['Housing levy (both)', money(totals.housing * 2)], ['Net pay', money(totals.net)], ['Employer cost', money(totals.gross + totals.employer)]].map(([text, value]) => <div key={text} style={s.stat}><div style={label}>{text}</div><div style={{ fontSize: 18, fontWeight: 800, marginTop: 4 }}>{value}</div></div>)}
    </div>
    <div style={s.card}><div style={{ overflowX: 'auto' }}><table style={s.table}><thead><tr>{heads.map((h) => <th key={h} style={s.th}>{h}</th>)}</tr></thead><tbody>
      {loading && <tr><td colSpan={heads.length} style={{ ...s.td, padding: 32, textAlign: 'center', color: C.sub }}>Loading payroll period...</td></tr>}
      {!loading && eligible.length === 0 && <tr><td colSpan={heads.length} style={{ ...s.td, padding: 32, textAlign: 'center', color: C.sub }}>No active staff with a monthly salary are ready for this payroll period.</td></tr>}
      {!loading && shown.items.map(({ person, record, slip }) => <Fragment key={person.id}>
        <tr>
          <td style={s.td}><button type="button" onClick={() => setOpen(open === person.id ? null : person.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: C.text }}><strong>{person.full_name}</strong></button><div style={{ color: C.sub, fontSize: 11, marginTop: 2 }}>{[person.role || 'Staff', person.department].filter(Boolean).join(' · ')}</div></td>
          <td style={s.td}>{money(slip.gross)}</td>
          <td style={s.td}>{money(slip.nssf)}</td>
          <td style={s.td}>{money(slip.shif)}</td>
          <td style={s.td}>{money(slip.housing)}</td>
          <td style={s.td}>{money(slip.paye)}</td>
          <td style={s.td}>{editable(record)
            ? <input aria-label={`Loans and other deductions for ${person.full_name}`} type="number" min="0" step="any" value={other[person.id] ?? (slip.other || '')} placeholder="0" onChange={(event) => setOther((o) => ({ ...o, [person.id]: event.target.value }))} style={{ ...s.input, width: 100 }} />
            : money(slip.other)}</td>
          <td style={{ ...s.td, fontWeight: 700, color: slip.net < 0 ? '#912018' : undefined }}>{money(slip.net)}</td>
          <td style={s.td}><span style={{ display: 'inline-flex', padding: '3px 7px', borderRadius: 999, fontSize: 10, fontWeight: 700, ...statusStyle(record?.status || 'Open') }}>{record?.status || 'Not generated'}</span></td>
        </tr>
        {open === person.id && <tr><td colSpan={heads.length} style={{ ...s.td, background: C.bg }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, fontSize: 12 }}>
            <div>Taxable pay: <strong>{money(slip.taxable)}</strong></div>
            <div>Personal relief: <strong>{money(slip.relief)}</strong></div>
            <div>Statutory total: <strong>{money(slip.statutory)}</strong></div>
            <div>Employer NSSF: <strong>{money(slip.employer?.nssf)}</strong></div>
            <div>Employer housing levy: <strong>{money(slip.employer?.housing)}</strong></div>
            <div>Rates from: <strong>{slip.rates_from || rates.effective_from}</strong></div>
          </div>
        </td></tr>}
      </Fragment>)}
    </tbody></table></div>
    {eligible.length > pageSize && <div style={{ padding: '0 12px 12px' }}><PaginationBar page={shown.page} pageSize={pageSize} total={eligible.length} onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1) }} compact /></div>}
    </div>
    {eligible.some((row) => row.slip.net < 0) && <div role="alert" style={{ color: '#912018', fontSize: 12, marginTop: 10 }}>Someone's deductions are more than their pay. Check the loans typed in.</div>}
    {rows.length > eligible.length && <div style={{ color: C.sub, fontSize: 12, marginTop: 10 }}>{rows.length - eligible.length} active staff record(s) are excluded because a monthly salary is not set.</div>}
  </section>
}
