// Billing by patient: one row per patient (pages of 20) however many visits and bills they have. Clicking a patient
// shows their whole billing history, every date, each bill in its own box with who pays and what is still owed.
import { useEffect, useMemo, useState } from 'react'
import supabase from '../../supabase'
import { useNarrow } from '../../ui'
import { billPayer, groupBillsByPatient, paidByMethod } from '../../utils/billingPatients'
import { isRunningBill } from '../../utils/visitClose'

const PAGE = 20
const th = { textAlign: 'left', padding: '8px 12px', fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', borderBottom: '1px solid #EAECF0', background: '#F9FAFB' }
const td = { padding: '9px 12px', fontSize: 13, color: '#344054', verticalAlign: 'middle', borderTop: '1px solid #F2F4F7' }
const Tag = ({ bg = '#F2F4F7', color = '#344054', children }) => <span style={{ background: bg, color, padding: '2px 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>
const day = (x) => (x ? new Date(x).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

export default function BillingByPatient({ invoices = [], patientsById = {}, hospitalId, formatKES, statusBadge, lines, canTakePayment, onPay, onView, onPrint, onItems, refreshKey = 0 }) {
  const phone = useNarrow(720)
  const [openKey, setOpenKey] = useState(null)
  const [page, setPage] = useState(0)
  const [history, setHistory] = useState(null)
  const [pays, setPays] = useState([])
  const groups = useMemo(() => groupBillsByPatient(invoices), [invoices])
  const pages = Math.max(1, Math.ceil(groups.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const open = openKey ? groups.find((g) => g.key === openKey) || null : null

  useEffect(() => { setPage(0) }, [invoices.length])
  // every bill this patient ever had, not only the dates on screen
  useEffect(() => {
    if (!open || !hospitalId) { setHistory(null); return undefined }
    let live = true
    const q = supabase.from('invoices').select('*').eq('hospital_id', hospitalId)
    const query = open.patientId ? q.eq('patient_id', open.patientId) : q.eq('patient_name', open.name)
    query.order('created_at', { ascending: false }).limit(500).then(({ data, error }) => {
      if (live) setHistory(error ? open.bills : (data || []).filter((inv) => (open.patientId ? String(inv.patient_id) === String(open.patientId) : true)))
    }, () => { if (live) setHistory(open.bills) })
    return () => { live = false }
  }, [openKey, hospitalId, refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // the money taken on those bills, by method (cash, M-Pesa, card…)
  useEffect(() => {
    const ids = (history || []).map((inv) => inv.id).filter(Boolean)
    if (!ids.length) { setPays([]); return undefined }
    let live = true
    supabase.from('payments').select('invoice_id, kind, method, amount, status').eq('hospital_id', hospitalId).in('invoice_id', ids.slice(0, 300))
      .then(({ data }) => { if (live) setPays(data || []) }, () => { if (live) setPays([]) })
    return () => { live = false }
  }, [history, hospitalId]) // eslint-disable-line react-hooks/exhaustive-deps

  const whoLine = (g) => {
    const p = patientsById[g.patientId] || {}
    return [p.patient_no || p.patient_number, p.phone].filter(Boolean).join(' · ')
  }
  const payerTag = (g) => (g.payers.length ? <Tag bg="#EFF8FF" color="#175CD3">{g.payers.join(', ')}</Tag> : <Tag>Self-pay</Tag>)
  const btn = { padding: '5px 10px', fontSize: 12, fontWeight: 600, borderRadius: 8, border: '1px solid #D0D5DD', background: '#fff', color: '#344054', cursor: 'pointer', whiteSpace: 'nowrap' }

  const billBox = (inv) => {
    const insurer = billPayer(inv)
    const balance = Number(inv.balance_kes || 0)
    const items = lines(inv)
    const how = insurer ? [] : paidByMethod([inv], pays)
    return (
      <article key={inv.id} data-bill={inv.invoice_no} aria-label={`Bill ${inv.invoice_no || ''}`} style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, boxShadow: '0 1px 3px rgba(16,24,40,.08)', marginBottom: 12, overflow: 'hidden' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '12px 14px 8px' }}>
          <b style={{ fontSize: 13.5, color: '#101828', fontFamily: 'monospace' }}>{inv.invoice_no || 'Bill'}</b>
          {statusBadge(inv.status)}
          {insurer ? <Tag bg="#EFF8FF" color="#175CD3">Billed to {insurer}</Tag> : <Tag>{inv.payment_method || 'Cash'}</Tag>}
          {isRunningBill(inv) && <Tag>Ward running bill · paid at discharge</Tag>}
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#667085' }}>{day(inv.created_at)}</span>
        </div>
        <div style={{ padding: '0 14px 8px', fontSize: 12.5, color: '#344054' }}>
          {items.slice(0, 6).map((line, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '3px 0', borderTop: i ? '1px solid #F2F4F7' : 'none' }}>
              <span style={{ overflowWrap: 'anywhere' }}>{line.label}{line.qty > 1 ? ` × ${line.qty}` : ''}</span>
              <span style={{ whiteSpace: 'nowrap' }}>{formatKES(line.total || 0)}</span>
            </div>
          ))}
          {items.length > 6 && <div style={{ color: '#667085' }}>+{items.length - 6} more items</div>}
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', padding: '10px 14px', borderTop: '1px solid #F2F4F7', background: '#F9FAFB', fontSize: 12.5 }}>
          <span>Total <b>{formatKES(inv.amount_kes || 0)}</b></span>
          <span>Paid <b>{formatKES(inv.paid_kes || 0)}</b>{how.length > 0 && <span style={{ color: '#667085' }}> · {how.map((h) => `${h.label} ${formatKES(h.amount)}`).join(', ')}</span>}</span>
          {insurer
            ? <span style={{ color: '#175CD3', fontWeight: 700 }}>{balance > 0 ? `${formatKES(balance)} claimed from ${insurer}` : `Settled by ${insurer}`}</span>
            : <span style={{ color: balance > 0 ? '#B42318' : '#027A48', fontWeight: 700 }}>{balance > 0 ? `Due ${formatKES(balance)}` : 'Nothing due'}</span>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {!insurer && balance > 0 && canTakePayment && ['Pending', 'Partial'].includes(inv.status) && <button type="button" style={{ ...btn, background: '#0F6E56', borderColor: '#0F6E56', color: '#fff' }} onClick={() => onPay(inv)}>Take payment</button>}
            <button type="button" style={btn} onClick={() => onView(inv)}>Receipt</button>
            <button type="button" style={btn} onClick={() => onPrint(inv)}>Print</button>
            {items.length > 1 && <button type="button" style={btn} onClick={() => onItems(inv)}>Items</button>}
          </span>
        </div>
      </article>
    )
  }

  const bills = history || open?.bills || []
  const totals = groupBillsByPatient(bills)[0]
  const methods = paidByMethod(bills, pays)
  const panel = open && (
    <aside aria-label="Patient billing" style={{ background: '#F9FAFB', border: '1px solid #EAECF0', borderRadius: 12, minWidth: 0, position: phone ? 'static' : 'sticky', top: 8 }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #EAECF0', background: '#fff', borderRadius: '12px 12px 0 0' }}>
        {phone && <button type="button" style={{ ...btn, marginBottom: 8 }} onClick={() => setOpenKey(null)}>← All patients</button>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#101828' }}>{open.name}</div>
            <div style={{ fontSize: 12.5, color: '#475467' }}>{[whoLine(open), `${bills.length} bill${bills.length !== 1 ? 's' : ''}, all dates`].filter(Boolean).join(' · ')}</div>
          </div>
          {!phone && <button type="button" aria-label="Close patient" onClick={() => setOpenKey(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 18, color: '#667085', lineHeight: 1 }}>×</button>}
        </div>
        {totals && (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
            <span>Billed <b>{formatKES(totals.total)}</b></span>
            <span>Paid <b>{formatKES(totals.paid)}</b></span>
            <span style={{ color: totals.due > 0 ? '#B42318' : '#027A48', fontWeight: 700 }}>{totals.due > 0 ? `Patient owes ${formatKES(totals.due)}` : 'Patient owes nothing'}</span>
            {totals.insured > 0 && <span style={{ color: '#175CD3', fontWeight: 700 }}>{formatKES(totals.insured)} with {totals.payers.join(', ')}</span>}
          </div>
        )}
        {methods.length > 0 && (
          <div role="list" aria-label="Paid by" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#667085', textTransform: 'uppercase', letterSpacing: '.03em' }}>Paid by</span>
            {methods.map((m) => (
              <span role="listitem" key={`${m.insurer}${m.label}`} style={{ border: '1px solid #E4E7EC', background: m.insurer ? '#EFF8FF' : '#fff', color: m.insurer ? '#175CD3' : '#344054', borderRadius: 8, padding: '3px 8px', fontSize: 12, fontWeight: 600 }}>
                {m.label}{m.insurer ? ' (billed)' : ''} <b>{formatKES(m.amount)}</b>
              </span>
            ))}
          </div>
        )}
      </div>
      <div style={{ padding: 14, overflow: 'auto', maxHeight: phone ? 'none' : 'calc(var(--screen-h, 100vh) - 200px)' }}>
        {history === null && <div style={{ fontSize: 12.5, color: '#667085', marginBottom: 8 }}>Loading every bill…</div>}
        {bills.map(billBox)}
      </div>
    </aside>
  )
  if (phone && open) return panel

  const slim = Boolean(open) || phone
  const cols = slim ? [['Patient', '52%'], ['Owes', '26%'], ['Bills', '22%']] : [['Patient', '28%'], ['Who pays', '18%'], ['Bills', '8%'], ['Billed', '12%'], ['Paid', '12%'], ['Patient owes', '12%'], ['Last bill', '10%']]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: open ? 'minmax(0, 2fr) minmax(0, 3fr)' : 'minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>
      <div style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'hidden', minWidth: 0 }}>
        <table aria-label="Patients billing" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead><tr>{cols.map(([h, width]) => <th key={h} style={{ ...th, width }}>{h}</th>)}</tr></thead>
          <tbody>
            {groups.slice(cur * PAGE, cur * PAGE + PAGE).map((g) => (
              <tr key={g.key} aria-selected={g.key === openKey} onClick={() => setOpenKey(g.key === openKey ? null : g.key)} style={{ cursor: 'pointer', background: g.key === openKey ? '#F0F7F4' : '#fff' }}>
                <td style={td}>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setOpenKey(g.key === openKey ? null : g.key) }} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: '#101828', cursor: 'pointer', textAlign: 'left' }}>{g.name}</button>
                  <div style={{ fontSize: 12, color: '#667085', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{whoLine(g) || (slim && g.payers.length ? g.payers.join(', ') : '')}</div>
                </td>
                {!slim && <td style={td}>{payerTag(g)}</td>}
                {slim ? (
                  <>
                    <td style={{ ...td, fontWeight: 700, color: g.due > 0 ? '#B42318' : '#027A48', whiteSpace: 'nowrap' }}>{g.due > 0 ? formatKES(g.due) : 'Nothing'}</td>
                    <td style={td}>{g.bills.length}</td>
                  </>
                ) : (
                  <>
                    <td style={td}>{g.bills.length}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{formatKES(g.total)}</td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>{formatKES(g.paid)}</td>
                    <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap', color: g.due > 0 ? '#B42318' : '#027A48' }}>{g.due > 0 ? formatKES(g.due) : 'Nothing'}</td>
                    <td style={{ ...td, fontSize: 12, color: '#667085' }}>{day(g.last)}</td>
                  </>
                )}
              </tr>
            ))}
            {!groups.length && <tr><td colSpan={cols.length} style={{ ...td, textAlign: 'center', color: '#667085', padding: 28 }}>No bills match. Try "All Time" to search every date.</td></tr>}
          </tbody>
        </table>
        {groups.length > PAGE && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', padding: '8px 12px', borderTop: '1px solid #EAECF0', fontSize: 12.5, color: '#475467' }}>
            <span>{cur * PAGE + 1}–{Math.min(groups.length, (cur + 1) * PAGE)} of {groups.length} patients</span>
            <button type="button" style={{ ...btn, opacity: cur ? 1 : 0.5 }} disabled={!cur} onClick={() => setPage(cur - 1)}>‹ Previous</button>
            <span>Page {cur + 1} of {pages}</span>
            <button type="button" style={{ ...btn, opacity: cur < pages - 1 ? 1 : 0.5 }} disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next ›</button>
          </div>
        )}
      </div>
      {panel}
    </div>
  )
}
