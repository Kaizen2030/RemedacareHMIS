// Billing by patient: one entry per patient however many bills and visits they have, with what is still owed in cash
// kept apart from what is billed to SHA or an insurer.

const SELF_PAY = ['cash', 'm-pesa', 'mpesa', 'card', 'bank transfer', 'cheque', 'airtel money', 'split', '']

/** The insurer a bill is charged to, or '' when the patient pays. */
export function billPayer(inv = {}) {
  if (inv.insurer) return String(inv.insurer)
  const method = String(inv.payment_method || '').trim()
  if (/^sha\b/i.test(method)) return 'SHA'
  if (!method || SELF_PAY.includes(method.toLowerCase()) || /^credit$/i.test(method)) return ''
  return method
}

export const billKey = (inv = {}) => (inv.patient_id ? String(inv.patient_id) : `name:${String(inv.patient_name || 'Unknown').trim().toLowerCase()}`)

/** One entry per patient. Patients who still owe cash first, then the newest activity. */
export function groupBillsByPatient(invoices = []) {
  const map = new Map()
  for (const inv of invoices) {
    const key = billKey(inv)
    if (!map.has(key)) map.set(key, { key, patientId: inv.patient_id || null, name: inv.patient_name || 'Unknown', bills: [], total: 0, paid: 0, due: 0, insured: 0, payers: new Set(), last: 0 })
    const g = map.get(key)
    const amount = Number(inv.amount_kes || 0), balance = Number(inv.balance_kes || 0)
    const payer = billPayer(inv)
    g.bills.push(inv)
    if (inv.status === 'Cancelled') continue
    g.total += amount
    g.paid += Number(inv.paid_kes || 0)
    if (payer) { g.insured += balance; g.payers.add(payer) } else g.due += balance
    g.last = Math.max(g.last, new Date(inv.created_at || 0).getTime() || 0)
  }
  return [...map.values()]
    .map((g) => ({ ...g, payers: [...g.payers] }))
    .sort((a, b) => (b.due > 0) - (a.due > 0) || b.last - a.last)
}

const SHORT = { cash: 'Cash', mpesa: 'M-Pesa', mpesa_manual: 'M-Pesa', airtel_money: 'Airtel Money', card_online: 'Card', card_pos: 'Card', bank_transfer: 'Bank', cheque: 'Cheque', other: 'Other' }
const shortMethod = (m) => {
  const s = String(m || '').trim()
  if (SHORT[s]) return SHORT[s]
  if (/m-?pesa/i.test(s)) return 'M-Pesa'
  if (/card/i.test(s)) return 'Card'
  return s || 'Cash'
}

/**
 * How a patient's bills were paid: money per method (from the payments ledger, refunds taken off;
 * a bill with money but no ledger rows counts under its own method) plus what each insurer was billed.
 * Returns [{ label, amount, insurer }] largest first.
 */
export function paidByMethod(bills = [], payments = []) {
  const ids = new Set(bills.map((b) => String(b.id)))
  const sums = new Map()
  const add = (label, amount, insurer = false) => {
    if (!(amount > 0) && !(amount < 0)) return
    const k = `${insurer ? 'i' : 'm'}:${label}`
    const cur = sums.get(k) || { label, amount: 0, insurer }
    cur.amount += amount
    sums.set(k, cur)
  }
  const withLedger = new Set()
  for (const p of payments) {
    if (!ids.has(String(p.invoice_id)) || (p.status && p.status !== 'completed')) continue
    withLedger.add(String(p.invoice_id))
    add(shortMethod(p.method), (p.kind === 'refund' ? -1 : 1) * Number(p.amount || 0))
  }
  for (const b of bills) {
    if (b.status === 'Cancelled') continue
    const insurer = billPayer(b)
    if (insurer) add(insurer, Number(b.amount_kes || 0), true)
    else if (!withLedger.has(String(b.id))) add(shortMethod(b.payment_method), Number(b.paid_kes || 0))
  }
  return [...sums.values()].filter((s) => Math.abs(s.amount) > 0.004).sort((a, b) => b.amount - a.amount)
}
