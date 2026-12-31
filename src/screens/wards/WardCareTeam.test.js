import { describe, expect, it, vi } from 'vitest'
vi.mock('../../supabase', () => ({ default: {} }))
import { careEvents, careTeam } from './WardCareTeam'

describe('care team', () => {
  it('lists who did what, responsible doctor first, each person once', () => {
    const events = careEvents({
      admission: { admitting_doctor: 'Esther Mutua', admitting_department: 'Emergency', admission_date: '2026-12-30T08:00:00Z' },
      prescriptions: [{ drug_name: 'Normal saline', prescribed_by: 'Dr. Esther Mutua', dispensed_by: 'Grace Kamau', dispensed_from: 'ICU', created_at: '2026-12-30T09:00:00Z', dispensed_at: '2026-12-30T09:30:00Z' }],
      doses: [{ drug_name: 'Normal saline', administered_by_name: 'Nurse Achieng', administered_at: '2026-12-30T10:00:00Z' }],
      labs: [{ test_type: 'Blood sugar', ordered_by: 'Esther Mutua', performed_by: 'Brian Otieno', completed_at: '2026-12-30T11:00:00Z' }],
      notes: [{ nurse_name: 'Current Nurse', created_at: '2026-12-30T12:00:00Z' }],
    })
    expect(events.some((e) => e.what === 'Dispensed Normal saline at ICU' && e.who === 'Grace Kamau')).toBe(true)
    expect(events.some((e) => e.who === 'Current Nurse')).toBe(false)
    const team = careTeam(events)
    expect(team[0]).toMatchObject({ who: 'Dr. Esther Mutua', roles: ['Responsible doctor', 'Doctor'], count: 3 })
    expect(team.map((p) => p.who)).toEqual(expect.arrayContaining(['Grace Kamau', 'Nurse Achieng', 'Brian Otieno']))
  })
})
