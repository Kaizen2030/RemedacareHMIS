import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PlaceOrders, { placeServesVisit } from './PlaceOrders'

const { db } = vi.hoisted(() => ({ db: { tables: {} } }))
vi.mock('../../supabase', () => {
  const from = (t) => {
    const q = { select: () => q, eq: () => q, in: () => q, order: () => q, limit: () => q,
      then: (res, rej) => Promise.resolve({ data: db.tables[t] || [], error: null }).then(res, rej) }
    return q
  }
  return { default: { from } }
})

const icu = { name: 'ICU', kind: 'satellite', departments: ['ICU'] }
const emergency = { name: 'Emergency pharmacy', kind: 'satellite', departments: ['Emergency', 'Emergency Medicine'] }
const kevin = { id: 'v2', status: 'Admitted', ward: 'ICU', bed_no: 'ICU01', speciality: 'Emergency', patients: { full_name: 'Kevin Ouma Odhiambo' } }

describe('ward and department pharmacy orders', () => {
  it('a ward serves its beds; emergency serves its patients until they get a bed', () => {
    expect(placeServesVisit(icu, kevin)).toBe(true)
    expect(placeServesVisit(emergency, kevin)).toBe(false)
    expect(placeServesVisit(emergency, { ...kevin, ward: 'ICU', bed_no: null, status: 'Admission Requested' })).toBe(true)
    expect(placeServesVisit({ name: 'Inpatient pharmacy', departments: ['Inpatient'] }, kevin)).toBe(true)
  })
  it('lists the ICU patients waiting for drugs', async () => {
    db.tables = {
      prescriptions: [{ id: 'r1', visit_id: 'v2', drug_name: 'Soluble insulin', dosage: '0.1 U/kg/h', route: 'IV', status: 'Pending', prescribed_by: 'Dr. Esther Mutua' },
        { id: 'r2', visit_id: 'v9', drug_name: 'Amoxicillin', status: 'Pending' }],
      visits: [kevin, { id: 'v9', status: 'Prescription', speciality: 'ENT', patients: { full_name: 'Mary Wanjiku' } }],
    }
    render(<PlaceOrders hospitalId="h1" place={icu} />)
    expect(await screen.findByText(/1 patients, 1 drugs/)).toBeTruthy()
    expect(screen.getByText('Kevin Ouma Odhiambo')).toBeTruthy()
    expect(screen.getByText(/Soluble insulin/)).toBeTruthy()
    expect(screen.queryByText('Mary Wanjiku')).toBeNull()
  })
})
