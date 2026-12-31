import { describe, expect, it } from 'vitest'
import { PHARMACY_LISTS, fillLines, listKeyFor, matchList } from './pharmacyLists'

describe('standard drug lists', () => {
  it('chooses the list from the place name', () => {
    expect(listKeyFor('Emergency pharmacy')).toBe('emergency')
    expect(listKeyFor('Casualty')).toBe('emergency')
    expect(listKeyFor('ICU / HDU')).toBe('icu')
    expect(listKeyFor('Newborn Unit (NBU / NICU)')).toBe('paediatric')
    expect(listKeyFor('Paediatric pharmacy')).toBe('paediatric')
    expect(listKeyFor('Maternity')).toBe('maternity')
    expect(listKeyFor('Theatre')).toBe('theatre')
    expect(listKeyFor('Eye Clinic')).toBe('eye')
    expect(listKeyFor('ART / CCC pharmacy')).toBe('art')
    expect(listKeyFor('TB pharmacy')).toBe('tb')
    expect(listKeyFor('Outpatient pharmacy')).toBe('outpatient')
    expect(listKeyFor('Surgical Ward')).toBe('ward')
    expect(listKeyFor('Somewhere new')).toBe('ward')
  })

  it('every list has lines with a level', () => {
    for (const list of Object.values(PHARMACY_LISTS)) {
      expect(list.items.length).toBeGreaterThan(4)
      for (const l of list.items) { expect(l.keep).toBeGreaterThan(0); expect(l.find.length).toBeGreaterThan(0) }
    }
  })

  it('finds the hospital own medicines, and says what is not stocked', () => {
    const inv = [
      { id: 'a', drug_name: 'Normal Saline (Abacus) 0.9%', quantity_in_stock: 40 },
      { id: 'b', drug_name: 'Actrapid 100IU/ml', generic_name: 'Soluble insulin', quantity_in_stock: 5 },
      { id: 'c', drug_name: 'Mixtard 30/70', generic_name: 'Insulin isophane', quantity_in_stock: 9 },
      { id: 'd', drug_name: 'Hydrocortisone cream 1%', quantity_in_stock: 20 },
      { id: 'e', drug_name: 'Solu-Cortef 100mg injection', generic_name: 'Hydrocortisone sodium succinate', quantity_in_stock: 3 },
      { id: 'f', drug_name: 'Dextrose 50% 50ml', quantity_in_stock: 4 },
      { id: 'g', drug_name: 'Dextrose 5% 500ml', quantity_in_stock: 4 },
    ]
    const { found, missing } = matchList(PHARMACY_LISTS.emergency.items, inv)
    const by = Object.fromEntries(found.map((x) => [x.line.name, x.item.id]))
    expect(by['Sodium chloride 0.9%']).toBe('a')
    expect(by['Soluble insulin (Actrapid)']).toBe('b')
    expect(by['Hydrocortisone 100 mg']).toBe('e')
    expect(by['Dextrose 50%']).toBe('f')
    expect(by['Dextrose 5%']).toBe('g')
    expect(Object.values(by)).not.toContain('c')
    expect(Object.values(by)).not.toContain('d')
    expect(missing.map((l) => l.name)).toContain('Adrenaline 1 mg/mL')
  })

  it('fills up to the level, never more than the main pharmacy has', () => {
    const rows = [
      { inventory_id: 'a', drug_name: 'Saline', par_level: 30, quantity: 10 },
      { inventory_id: 'b', drug_name: 'Insulin', par_level: 5, quantity: 0 },
      { inventory_id: 'c', drug_name: 'Full', par_level: 5, quantity: 6 },
      { inventory_id: 'd', drug_name: 'Off list', par_level: 5, quantity: 0, active: false },
    ]
    const { send, short } = fillLines(rows, { a: 100, b: 2, c: 50 })
    expect(send).toEqual([{ inventory_id: 'a', quantity: 20, drug_name: 'Saline' }, { inventory_id: 'b', quantity: 2, drug_name: 'Insulin' }])
    expect(short).toEqual(['Insulin'])
  })
})

describe('setting up a hospital', () => {
  it('a pharmacy for each service and each ward, department stock for theatre and others', async () => {
    const { setupPlan } = await import('./pharmacyLists')
    const plan = setupPlan(['ICU', 'Surgical Ward', 'surgical ward', ''])
    const by = Object.fromEntries(plan.map((p) => [p.name, p]))
    expect(by['Emergency pharmacy'].departments).toContain('Emergency')
    expect(by.ICU).toEqual({ name: 'ICU', kind: 'satellite', departments: ['ICU'] })
    expect(by['Surgical Ward'].kind).toBe('satellite')
    expect(plan.filter((p) => p.name.toLowerCase() === 'surgical ward')).toHaveLength(1)
    expect(by['ICU / HDU']).toBeUndefined()
    expect(by.Theatre.kind).toBe('department')
  })

  it('gives departments the pharmacy or stock a real hospital would', async () => {
    const { setupPlan, departmentKind, listKeyFor } = await import('./pharmacyLists')
    expect(departmentKind('Finance')).toBe('skip')
    expect(departmentKind('Laboratory')).toBe('skip')
    expect(departmentKind('Pharmacy')).toBe('skip')
    expect(departmentKind('CCC / HIV Clinic')).toBe('art')
    expect(departmentKind('Maternal and Child Health (MCH)')).toBe('mch')
    expect(departmentKind('Accident & Emergency')).toBe('emergency')
    expect(departmentKind('ENT')).toBe('clinic')
    const plan = setupPlan(['Medical Ward', 'ICU'], ['Emergency Medicine', 'ENT', 'Dermatology', 'CCC / HIV Clinic', 'TB Clinic', 'Oncology',
      'Theatre', 'Dental', 'Ophthalmology', 'MCH', 'Finance', 'Laboratory', 'Medical Ward', 'Renal Unit'])
    const by = Object.fromEntries(plan.map((p) => [p.name, p]))
    expect(by['Emergency pharmacy'].departments).toContain('Emergency Medicine')
    expect(by['Outpatient pharmacy'].departments).toEqual(expect.arrayContaining(['ENT', 'Dermatology']))
    expect(by['CCC pharmacy']).toEqual({ name: 'CCC pharmacy', kind: 'satellite', departments: ['CCC / HIV Clinic'] })
    expect(by['TB clinic pharmacy'].kind).toBe('satellite')
    expect(by['Oncology pharmacy'].departments).toEqual(['Oncology'])
    expect(by.Dental.kind).toBe('department')
    expect(by.Ophthalmology.kind).toBe('department')
    expect(by.MCH.kind).toBe('department')
    expect(by['Renal Unit'].kind).toBe('department')
    expect(by['Dialysis unit']).toBeUndefined()
    expect(by.Finance).toBeUndefined()
    expect(by['Medical Ward'].kind).toBe('satellite')
    expect(listKeyFor('MCH')).toBe('mch')
    expect(listKeyFor('CCC pharmacy')).toBe('art')
    expect(listKeyFor('Ophthalmology')).toBe('eye')
  })
})
