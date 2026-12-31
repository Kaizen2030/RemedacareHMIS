import { describe, expect, it } from 'vitest'
import { patientSafetyFacts, pharmacyCdsAlerts } from './cds'

const item = (drug_name, dosage = '', frequency = '') => ({ rx: { id: drug_name, drug_name, dosage, frequency }, inventoryItem: { drug_name } })

describe('pharmacy checks pregnancy and kidneys like consultation', () => {
  it('flags enalapril and methotrexate in pregnancy', () => {
    const alerts = pharmacyCdsAlerts({ age: 28, gender: 'Female', pregnancyStatus: 'Pregnant' }, [item('Enalapril 5mg'), item('Methotrexate 2.5mg')])
    expect(alerts.length).toBeGreaterThanOrEqual(2)
  })
  it('flags metformin in kidney failure', () => {
    const alerts = pharmacyCdsAlerts({ age: 60, gender: 'Male', labs: { egfr: 20 } }, [item('Metformin 500mg', '500mg', 'BD')])
    expect(alerts.length).toBeGreaterThanOrEqual(1)
  })
  it('takes the newest pregnancy answer and lab values', () => {
    const facts = patientSafetyFacts(
      [{ patient_id: 'p1', pregnancy_status: 'Pregnant' }, { patient_id: 'p1', pregnancy_status: 'Not pregnant' }],
      [{ patient_id: 'p1', result_json: { egfr: '25' } }, { patient_id: 'p1', result_json: { egfr: 80, potassium: 4.1 } }])
    expect(facts.p1).toEqual({ pregnancy_status: 'Pregnant', labs: { egfr: 25, potassium: 4.1 } })
  })
})
