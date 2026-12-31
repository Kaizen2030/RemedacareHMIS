import { describe, expect, it, vi } from 'vitest'
vi.mock('../supabase', () => ({ default: {} }))
vi.mock('../screens/stock/PlaceDrugList', () => ({ addStandardList: vi.fn() }))
import { placeFor } from './placeSync'

describe('placeFor', () => {
  it('gives a new ward its own pharmacy', () => {
    expect(placeFor({ ward: 'Surgical Ward B' })).toMatchObject({ name: 'Surgical Ward B', kind: 'satellite', departments: ['Surgical Ward B'] })
  })
  it('gives theatre its own stock and joins a clinic to a serving pharmacy', () => {
    expect(placeFor({ department: 'Theatre' })).toMatchObject({ name: 'Theatre', kind: 'department' })
    expect(placeFor({ department: 'ENT Clinic' })?.departments).toContain('ENT Clinic')
  })
  it('needs nothing for office departments', () => {
    expect(placeFor({ department: 'Finance' })).toBeNull()
  })
})
