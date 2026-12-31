import { describe, expect, it } from 'vitest'
import { expiryState, flowCsv, missingOf, satelliteInventory, servesGroup } from './departmentStock'

describe('department stock', () => {
  it('separates expired from soon to expire', () => {
    expect(expiryState([{ quantity: 2, expiry_date: '2026-01-01' }, { quantity: 5, expiry_date: '2026-03-01' }, { quantity: 0, expiry_date: '2026-02-11' }], '2026-02-10')).toEqual({ expired: 2, next: '2026-03-01', days: 19, soon: true })
    expect(expiryState([{ quantity: 5, expiry_date: null }]).soon).toBe(false)
  })
  it('counts what is missing at counts and on the way, never extra stock', () => {
    expect(missingOf({ count_difference: -3, lost_on_way: 1 })).toBe(4)
    expect(missingOf({ count_difference: 2, lost_on_way: 0 })).toBe(0)
  })
  it('a satellite sees its own quantities at the same prices, and its own patients', () => {
    expect(satelliteInventory([{ id: 1, quantity_in_stock: 90, selling_price: 5 }, { id: 2, quantity_in_stock: 9 }], [{ inventory_id: 1, quantity: 4, par_level: 10 }])).toEqual([{ id: 1, quantity_in_stock: 4, selling_price: 5, reorder_level: 10 }, { id: 2, quantity_in_stock: 0, reorder_level: 0 }])
    const label = (d) => `${d} Pharmacy`
    expect(servesGroup({ departments: ['Maternity'] }, { requestingDepartment: 'Maternity Pharmacy' }, label)).toBe(true)
    expect(servesGroup({ departments: ['Maternity'] }, { requestingDepartment: 'Outpatient Pharmacy' }, label)).toBe(false)
    expect(servesGroup({ departments: ['Inpatient'] }, { requestingDepartment: 'Outpatient Pharmacy', ward: 'Ward 2', bedNo: 'B1' }, label)).toBe(true)
    // waiting for an ICU bed in casualty: casualty serves; once in the bed, ICU does
    const kevin = { requestingDepartment: 'Emergency Pharmacy', ward: 'ICU' }
    expect(servesGroup({ departments: ['Emergency'] }, kevin, label)).toBe(true)
    expect(servesGroup({ departments: ['ICU'] }, kevin, label)).toBe(false)
    expect(servesGroup({ departments: ['ICU'] }, { ...kevin, bedNo: '3' }, label)).toBe(true)
    expect(servesGroup({ departments: ['Emergency'] }, { ...kevin, bedNo: '3' }, label)).toBe(false)
    expect(servesGroup({ departments: [] }, {}, label)).toBe(true)
  })
  it('the download cannot run a formula', () => {
    expect(flowCsv([{ location: 'ER', drug_name: '=1+1', count_difference: -3 }])).toContain("ER,'=1+1,")
    expect(flowCsv([{ location: 'ER', drug_name: 'x', count_difference: -3 }])).toContain(',-3,')
  })
})
