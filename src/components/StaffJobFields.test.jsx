import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import StaffJobFields from './StaffJobFields'
import { cadresFor, searchJobTitles } from '../data/hospitalWorkforce'

function Harness() {
  const [v, setV] = useState({ department: '', section: '', job_title: '', staff_level: '', speciality: '', role: 'Nurse' })
  return <><StaffJobFields value={v} onChange={(p) => setV((x) => ({ ...x, ...p }))} roles={['Nurse', 'Pharmacist']} /><output data-testid="v">{JSON.stringify(v)}</output></>
}
const value = () => JSON.parse(screen.getByTestId('v').textContent)

describe('staff job fields', () => {
  it('pharmacy shows its sections and pharmacy titles first; an intern title sets the level and access', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Pharmacy' } })
    fireEvent.click(screen.getByRole('button', { name: 'Oncology / chemo pharmacy' }))
    expect(value().section).toBe('Oncology / chemo pharmacy')
    const box = screen.getByLabelText('Job title')
    fireEvent.focus(box)
    expect(within(screen.getByRole('listbox')).getAllByRole('option')[0].textContent).toMatch(/Pharmacy$/)
    fireEvent.change(box, { target: { value: 'pharmacy intern' } })
    fireEvent.mouseDown(within(screen.getByRole('listbox')).getByRole('option', { name: /Pharmacy Intern/ }))
    expect(value()).toMatchObject({ job_title: 'Pharmacy Intern', staff_level: 'Intern', role: 'Pharmacist' })
  })
  it('every cadre has interns or students, and departments pick their professions', () => {
    expect(searchJobTitles('intern', 100).length).toBeGreaterThan(18)
    expect(cadresFor('Laboratory')[0]).toBe('Laboratory')
    expect(cadresFor('Radiology & Imaging')[0]).toBe('Imaging & radiotherapy')
  })
})
