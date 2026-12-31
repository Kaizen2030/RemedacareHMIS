import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ConsultationQueue from './ConsultationQueue'
import { wardPlace } from '../../utils/openVisits'

describe('doctor queue inpatients', () => {
  it('says where an inpatient is', () => {
    expect(wardPlace({ status: 'Admitted', ward: 'ICU', bed_no: 'ICU-01' })).toBe('ICU · bed ICU-01')
    expect(wardPlace({ status: 'Admission Requested', ward: 'ICU' })).toBe('Waiting for a bed in ICU')
  })
  it('lists admitted patients under Inpatients and opens them', () => {
    const onSelect = vi.fn()
    const kevin = { id: 'v2', patient_id: 'p2', status: 'Admitted', ward: 'ICU', bed_no: 'ICU-01', patients: { full_name: 'Kevin Ouma Odhiambo' } }
    render(<ConsultationQueue visits={[{ id: 'v1', patient_id: 'p1', status: 'Doctor', patients: { full_name: 'Peter Kiprono Rotich' } }]} inpatients={[kevin]} onSelect={onSelect} />)
    expect(screen.getByText('Inpatients (1)')).toBeTruthy()
    expect(screen.getByText('ICU · bed ICU-01')).toBeTruthy()
    fireEvent.click(screen.getByText('Kevin Ouma Odhiambo'))
    expect(onSelect).toHaveBeenCalledWith(kevin)
  })
})

describe('doctor queue for me', () => {
  it('starts an emergency doctor on emergency patients and their own, with All one click away', async () => {
    const { isForMe, doctorLabel, isGeneralDepartment } = await import('../../utils/openVisits')
    const esther = { full_name: 'Esther Mutua', department: 'Emergency', role: 'Medical Officer' }
    const opd = { full_name: 'Samuel Kimani', department: 'Outpatient', role: 'Medical Officer' }
    expect(doctorLabel(esther)).toBe('Dr. Esther Mutua')
    expect(isGeneralDepartment('General OPD')).toBe(true)
    expect(isForMe({ speciality: 'emergency' }, esther)).toBe(true)
    expect(isForMe({ speciality: 'Cardiology', assigned_doctor_name: 'Dr. Esther Mutua' }, esther)).toBe(true)
    expect(isForMe({ speciality: '' }, esther)).toBe(false)
    expect(isForMe({ speciality: '' }, opd)).toBe(true)
    expect(isForMe({ speciality: 'Emergency' }, opd)).toBe(false)

    const visits = [
      { id: 'a', patient_id: 'p1', status: 'Doctor', speciality: 'Emergency', patients: { full_name: 'Kevin Ouma' } },
      { id: 'b', patient_id: 'p2', status: 'Doctor', speciality: 'ENT', patients: { full_name: 'Mary Wanjiku' } },
    ]
    let filter = 'All'
    const { rerender } = render(<ConsultationQueue visits={visits} me={esther} filterSpec={filter} setFilterSpec={(f) => { filter = f }} />)
    expect(filter).toBe('__me')
    rerender(<ConsultationQueue visits={visits} me={esther} filterSpec={filter} setFilterSpec={(f) => { filter = f }} />)
    expect(screen.getByText('For me (1)')).toBeTruthy()
    expect(screen.queryByText('Mary Wanjiku')).toBeNull()
    expect(screen.getByText('Kevin Ouma')).toBeTruthy()
  })
})
