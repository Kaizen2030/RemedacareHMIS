import { describe, expect, it } from 'vitest'
import { runCds, timesPerDay } from './cds'

const rules = (rows, patient = {}) => runCds({ rows, patient }).map((a) => a.rule)

describe('dose checks the review found missing', () => {
  it('gentamicin 400mg TDS for a 12 kg child', () => {
    expect(rules([{ drug_name: 'Gentamicin injection', dosage: '400mg', frequency: 'TDS' }], { age: 2, weight_kg: 12 })).toContain('dose_paed:gentamicin')
  })
  it('daily methotrexate', () => {
    expect(rules([{ drug_name: 'Methotrexate 2.5mg', dosage: '15mg', frequency: 'OD' }])).toContain('weekly_only:methotrexate')
    expect(rules([{ drug_name: 'Methotrexate 2.5mg', dosage: '15mg', frequency: 'once weekly' }])).not.toContain('weekly_only:methotrexate')
  })
  it('digoxin 250mg', () => {
    expect(rules([{ drug_name: 'Digoxin', dosage: '250mg', frequency: 'OD' }], { age: 70 })).toContain('dose_single:digoxin')
    expect(rules([{ drug_name: 'Digoxin', dosage: '125mcg', frequency: 'OD' }], { age: 70 }).filter((r) => r.startsWith('dose'))).toEqual([])
  })
  it('knows vancomycin, oxytocin and adrenaline', () => {
    expect(rules([{ drug_name: 'Vancomycin', dosage: '5g', frequency: 'BD' }], { age: 40 })).toContain('dose_single:vancomycin')
    expect(rules([{ drug_name: 'Oxytocin', dosage: '50 IU', frequency: 'stat' }])).toContain('dose_units:oxytocin')
    expect(rules([{ drug_name: 'Oxytocin', dosage: '40 IU in 1L', frequency: 'infusion' }])).not.toContain('dose_units:oxytocin')
    expect(rules([{ drug_name: 'Adrenaline', dosage: '5mg', frequency: 'stat' }], { age: 30 })).toContain('dose_single:adrenaline')
  })
  it('reads 1x3 and says when a drug is not checked', () => {
    expect(timesPerDay('1x3')).toBe(3)
    expect(timesPerDay('1x3/7')).toBe(null)
    expect(rules([{ drug_name: 'Paracetamol', dosage: '1500mg', frequency: '1x3' }], { age: 30 })).toContain('dose_single:paracetamol')
    expect(rules([{ drug_name: 'Zzyzx herbal', dosage: '1 tab', frequency: 'OD' }])).toContain('not_checked')
  })
})
