import { describe, expect, it } from 'vitest'
import { FINAL_TAG, isInpatientVisit, isRunningBill, openWork, patientOwes, runningBillSummary } from './visitClose'

describe('closing a visit', () => {
  it('is done when drugs are released, labs finished and cash paid', () => {
    expect(openWork({
      prescriptions: [{ status: 'Released' }, { status: 'Rejected' }],
      labTests: [{ status: 'Completed' }],
      invoices: [{ status: 'Paid', balance_kes: 0, payment_method: 'Cash' }],
    })).toEqual({ done: true, reasons: [], owes: 0 })
  })
  it('stays open for what is left; SHA and insurer bills are not the patient\'s to pay', () => {
    const w = openWork({
      prescriptions: [{ status: 'Approved' }],
      labTests: [{ status: 'In Progress' }],
      invoices: [
        { status: 'Pending', balance_kes: 400, payment_method: 'Cash' },
        { status: 'Pending', balance_kes: 4000, payment_method: 'SHA', insurer: 'SHA' },
      ],
    })
    expect(w.done).toBe(false)
    expect(w.reasons).toEqual(['1 drug not released', '1 lab test not done', 'KES 400 not paid'])
    expect(patientOwes([{ status: 'Cancelled', balance_kes: 99, payment_method: 'Cash' }])).toBe(0)
  })
  it('knows inpatients and their running bill', () => {
    expect(isInpatientVisit({ status: 'Admitted' })).toBe(true)
    expect(isInpatientVisit({ status: 'Pharmacy', visit_type: 'IPD' })).toBe(true)
    expect(isInpatientVisit({ status: 'Pharmacy', visit_type: 'OPD' })).toBe(false)
    expect(isRunningBill({ notes: `WF|pharmacy|x|v|${runningBillSummary('Drugs')}` })).toBe(true)
    expect(isRunningBill({ notes: `WF|pharmacy|x|v|${FINAL_TAG} Drugs` })).toBe(false)
  })
})
