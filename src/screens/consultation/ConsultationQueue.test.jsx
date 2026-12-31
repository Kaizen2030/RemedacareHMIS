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
