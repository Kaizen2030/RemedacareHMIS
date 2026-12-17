import { describe, expect, it } from 'vitest'
import { CATALOGUE_DEPARTMENTS, JOB_TITLES, jobTitleInfo, searchJobTitles } from './hospitalWorkforce'
import { DEFAULT_ROLE_PERMISSIONS, canAccessScreen, resolveRole } from '../access'

describe('hospital workforce catalogue', () => {
  it('has a full hospital of job titles, each with a real access role and no duplicates', () => {
    expect(JOB_TITLES.length).toBeGreaterThan(350)
    const names = JOB_TITLES.map((j) => j.title.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
    for (const j of JOB_TITLES) expect(DEFAULT_ROLE_PERMISSIONS[j.access], j.title).toBeTruthy()
  })
  it('maps titles to what they can open', () => {
    expect(resolveRole('Physiotherapist')).toBe('Allied Clinical')
    expect(resolveRole('CT Radiographer')).toBe('Radiographer')
    expect(resolveRole('Matron')).toBe('Nurse')
    expect(resolveRole('Cook')).toBe('Support Staff')
    expect(resolveRole('Radiologist')).toBe('Doctor')
    expect(canAccessScreen('Radiographer', '/radiology')).toBe(true)
    expect(canAccessScreen('Doctor', '/radiology')).toBe(true)
    expect(canAccessScreen('Support Staff', '/patients')).toBe(false)
    expect(jobTitleInfo('midwife').cadre).toBe('Nursing & midwifery')
  })
  it('finds titles by a few letters and lists departments with their sections', () => {
    expect(searchJobTitles('sono').map((j) => j.title)).toContain('Sonographer')
    expect(CATALOGUE_DEPARTMENTS.length).toBeGreaterThan(60)
    expect(CATALOGUE_DEPARTMENTS.find((d) => d.name === 'Pharmacy').units).toContain('Outpatient pharmacy')
  })
})
