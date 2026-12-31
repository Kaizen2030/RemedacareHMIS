import { describe, expect, it, vi } from 'vitest'
vi.mock('../../supabase', () => ({ default: {} }))
import { officeLists } from './AdmissionsOffice'

const wards = [{ id: 'w1', name: 'ICU', ward_type: 'ICU' }, { id: 'w2', name: 'Medical Ward' }]
const beds = [
  { id: 'b1', ward_id: 'w1', bed_number: 'ICU01', status: 'Occupied', patient_id: 'p1', visit_id: 'v1' },
  { id: 'b2', ward_id: 'w1', bed_number: 'ICU02', status: 'Free' },
  { id: 'b3', ward_id: 'w2', bed_number: 'M1', status: 'Free' },
]

describe('officeLists', () => {
  it('lists each waiting patient once, urgent first', () => {
    const { waiting } = officeLists({ wards, beds, requests: [
      { id: 'r1', patient_id: 'p2', status: 'Pending', priority: 'Routine', created_at: new Date().toISOString() },
      { id: 'r2', patient_id: 'p2', status: 'Pending', priority: 'Routine' },
      { id: 'r3', patient_id: 'p3', status: 'Pending', priority: 'Emergency' },
      { id: 'r4', patient_id: 'p4', status: 'Admitted' },
    ] })
    expect(waiting.map((r) => r.patient_id)).toEqual(['p3', 'p2'])
  })
  it('counts beds per ward', () => {
    const { board } = officeLists({ wards, beds })
    expect(board[0]).toMatchObject({ name: 'ICU', total: 2, used: 1, free: 1, pct: 50 })
  })
  it('splits cash owed from claims and finds discharges due', () => {
    const { bills, discharges } = officeLists({ wards, beds,
      admissions: [{ id: 'a1', patient_id: 'p1', visit_id: 'v1', status: 'Active', target_discharge_date: '2026-12-30' }, { id: 'a2', patient_id: 'p1', status: 'Active' }],
      invoices: [
        { visit_id: 'v1', amount_kes: 5000, balance_kes: 5000, payment_method: 'SHA', insurer: 'SHA' },
        { visit_id: 'v1', amount_kes: 800, balance_kes: 800, payment_method: 'Cash' },
      ] }, '2026-12-31')
    expect(bills).toHaveLength(1)
    expect(bills[0]).toMatchObject({ wardName: 'ICU', bedNo: 'ICU01', total: 5800, cash: 800, claim: 5000, payer: 'SHA' })
    expect(discharges).toHaveLength(1)
  })
})
