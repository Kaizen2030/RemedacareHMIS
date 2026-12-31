import { describe, expect, it } from 'vitest'
import { withWaitingVisits } from './Wards'

describe('patients waiting for a bed', () => {
  it('a visit the doctor admitted shows at the ward chosen, once', () => {
    const wards = [{ id: 'w-icu', name: 'ICU' }]
    const visits = [
      { id: 'v2', patient_id: 'p2', status: 'Admission Requested', visit_type: 'Emergency', speciality: 'Emergency', ward: 'icu', patients: { full_name: 'Kevin Ouma Odhiambo' } },
      { id: 'v3', patient_id: 'p3', status: 'Admission Requested', ward: 'ICU' },
      { id: 'v4', patient_id: 'p4', status: 'Admission Requested' },
    ]
    const list = withWaitingVisits([{ id: 'r1', visit_id: 'v3' }], visits, wards, [{ visit_id: 'v4', status: 'Active' }])
    expect(list.map((r) => r.id)).toEqual(['visit:v2', 'r1'])
    expect(list[0]).toEqual(expect.objectContaining({ requested_ward_id: 'w-icu', admission_type: 'Emergency', priority: 'Urgent', patient_name: 'Kevin Ouma Odhiambo' }))
  })
})
