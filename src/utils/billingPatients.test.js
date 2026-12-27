import { describe, expect, it } from 'vitest'
import { billPayer, groupBillsByPatient, paidByMethod } from './billingPatients'

const inv = (id, patient_id, more = {}) => ({ id, patient_id, patient_name: patient_id, amount_kes: 100, paid_kes: 0, balance_kes: 100, status: 'Pending', payment_method: 'Cash', created_at: '2026-12-20T08:00:00Z', ...more })

describe('billing by patient', () => {
  it('names who a bill is charged to', () => {
    expect(billPayer({ insurer: 'AAR Insurance' })).toBe('AAR Insurance')
    expect(billPayer({ payment_method: 'SHA (Social Health Authority)' })).toBe('SHA')
    expect(billPayer({ payment_method: 'M-Pesa' })).toBe('')
    expect(billPayer({ payment_method: 'Credit' })).toBe('')
  })
  it('one entry per patient however many visits; insurance kept apart from cash owed', () => {
    const rows = groupBillsByPatient([
      inv('a', 'mary'), inv('b', 'mary', { created_at: '2026-12-27T08:00:00Z', payment_method: 'SHA', insurer: 'SHA', balance_kes: 300, amount_kes: 300 }),
      inv('c', 'kevin', { status: 'Paid', paid_kes: 100, balance_kes: 0 }),
      inv('d', 'mary', { status: 'Cancelled' }),
    ])
    expect(rows.map((r) => r.key)).toEqual(['mary', 'kevin'])
    expect(rows[0]).toMatchObject({ due: 100, insured: 300, total: 400, payers: ['SHA'] })
    expect(rows[0].bills).toHaveLength(3)
  })
  it('walk-ins without a patient record group by name', () => {
    const rows = groupBillsByPatient([inv('a', null, { patient_name: 'John Doe' }), inv('b', null, { patient_name: 'john doe ' })])
    expect(rows).toHaveLength(1)
  })
  it('sums how one patient paid across all departments', () => {
    const bills = [
      inv('a', 'mary', { status: 'Paid', paid_kes: 700, balance_kes: 0 }),
      inv('b', 'mary', { status: 'Paid', paid_kes: 200, balance_kes: 0, payment_method: 'M-Pesa' }),
      inv('c', 'mary', { insurer: 'SHA', payment_method: 'SHA', amount_kes: 900 }),
    ]
    const payments = [
      { invoice_id: 'a', method: 'cash', amount: 500, status: 'completed' },
      { invoice_id: 'a', method: 'mpesa_manual', amount: 300, status: 'completed' },
      { invoice_id: 'a', method: 'mpesa_manual', amount: 100, kind: 'refund', status: 'completed' },
      { invoice_id: 'zz', method: 'cash', amount: 999, status: 'completed' },
    ]
    expect(paidByMethod(bills, payments)).toEqual([
      { label: 'SHA', amount: 900, insurer: true },
      { label: 'Cash', amount: 500, insurer: false },
      { label: 'M-Pesa', amount: 400, insurer: false },
    ])
  })
})
