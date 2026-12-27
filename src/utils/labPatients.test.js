import { describe, expect, it } from 'vitest'
import { groupLabPatients, labVerdict, resultRows, usualRange } from './labPatients'

const t = (id, patient_id, more = {}) => ({ id, patient_id, patient_name: patient_id, status: 'Pending', priority: 'Routine', ordered_at: '2026-12-18T08:00:00Z', ...more })

describe('lab by patient', () => {
  it('keeps two patients with the same name apart, and sorts urgent first and finished last', () => {
    const list = groupLabPatients([
      t(1, 'a', { patient_name: 'Mary', status: 'Complete' }), t(2, 'b', { patient_name: 'Mary' }), t(3, 'c', { priority: 'STAT', ordered_at: '2026-12-18T09:00:00Z' }), t(4, 'b', { status: 'Complete', priority: 'STAT' }),
    ])
    expect(list.map((p) => [p.key, p.done, p.total, p.priority])).toEqual([['c', 0, 1, 'STAT'], ['b', 1, 2, 'Routine'], ['a', 1, 1, 'Routine']])
  })
  it('a panel gives one row per measurement with its range and flag', () => {
    const rows = resultRows({ test_type: 'Urea & Electrolytes', status: 'Complete', result_json: { potassium: 6.8, sodium: 140 } })
    expect(rows.find((r) => r.label === 'Potassium')).toMatchObject({ value: '6.8', range: '3.5–5.1', flag: 'critical' })
    expect(rows.find((r) => r.label === 'Sodium')).toMatchObject({ flag: 'normal' })
    expect(rows.find((r) => r.label === 'Creatinine')).toMatchObject({ value: '', range: '45–110', flag: '' })
  })
  it('reads the values from the text when the structured columns are missing', () => {
    const rows = resultRows({ test_type: 'Full Blood Count (FBC)', status: 'Complete', result_text: 'Haemoglobin: 9.1 g/dL\nPlatelets: 210 ×10⁹/L' })
    expect(rows.map((r) => [r.value, r.flag])).toEqual([['9.1', 'low'], ['', ''], ['210', 'normal']])
  })
  it("the lab's own range wins; a usual range never flags the result", () => {
    expect(resultRows({ test_type: 'HbA1c', status: 'Complete', result_value: '9.8', reference_range: '4–6' })[0]).toMatchObject({ range: '4–6', usual: false, flag: '' })
    expect(resultRows({ test_type: 'HbA1c', status: 'Complete', result_value: '9.8' })[0]).toMatchObject({ usual: true, flag: '' })
  })
  it('a urine ratio is not shown as blood kidney function', () => {
    expect(resultRows({ test_type: 'Urine Protein:Creatinine Ratio', status: 'Pending' })).toHaveLength(1)
    expect(usualRange('Urine Albumin:Creatinine Ratio (UACR)')).toContain('3 mg/mmol')
    expect(usualRange('Biopsy - Tissue')).toBe('')
  })
})

describe('labVerdict', () => {
  it('never counts an abnormal note as normal', () => {
    expect(labVerdict({ test_type: 'HbA1c', status: 'Complete', result_value: '8.4%', interpretation: 'Abnormal - High' })).toBe('abnormal')
    expect(labVerdict({ test_type: 'Malaria RDT', status: 'Complete', result_value: 'Negative', interpretation: 'Negative' })).toBe('normal')
    expect(labVerdict({ test_type: 'HIV Rapid', status: 'Complete', result_value: 'Non-reactive', interpretation: 'Non-reactive' })).toBe('normal')
  })
  it('uses the measurements when the lab wrote no note', () => {
    expect(labVerdict({ test_type: 'Urea & Electrolytes', status: 'Complete', result_json: { urea: 5.1, creatinine: 68, sodium: 139, potassium: 5.9 } })).toBe('abnormal')
    expect(labVerdict({ test_type: 'Urea & Electrolytes', status: 'Complete', result_json: { urea: 5.1, creatinine: 68, sodium: 139, potassium: 4.2 } })).toBe('normal')
    expect(labVerdict({ test_type: 'Lipid Profile', status: 'Complete', result_value: 'LDL 3.9' })).toBe('')
  })
})
