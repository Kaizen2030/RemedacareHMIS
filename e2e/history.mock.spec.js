// Who was here, by date, in every department: pick dates, search a name, page through, export for audit.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

test.use({ viewport: { width: 1440, height: 900 } })
const ago = (d) => new Date(Date.now() - d * 86400000).toISOString()

function setup() {
  const db = new MockSupabase()
  const mary = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Mary Wanjiru Kamau', patient_no: 'RMC-0001', phone: '0700000101' }
  const kevin = { id: 'p2', hospital_id: HOSPITAL_ID, full_name: 'Kevin Ouma Odhiambo', patient_no: 'RMC-0002', phone: '0700000201' }
  db.seed('patients', [mary, kevin])
  db.seed('prescriptions', [
    { id: 'r1', hospital_id: HOSPITAL_ID, patient_id: 'p1', patient_name: mary.full_name, drug_name: 'Atova 20 mg', quantity: 30, status: 'Released', dispensed_by: 'Daniel Kiprotich', dispensed_at: ago(3), prescribed_by: 'Dr. Samuel Kimani', created_at: ago(3) },
    { id: 'r3', hospital_id: HOSPITAL_ID, patient_id: 'p1', patient_name: mary.full_name, drug_name: 'Glucomet 500 mg', quantity: 53, status: 'Released', dispensed_by: 'Daniel Kiprotich', dispensed_at: ago(3), prescribed_by: 'Dr. Samuel Kimani', created_at: ago(3) },
    { id: 'r2', hospital_id: HOSPITAL_ID, patient_id: 'p2', patient_name: kevin.full_name, drug_name: 'Insulin', quantity: 1, status: 'Released', dispensed_by: 'Daniel Kiprotich', dispensed_at: ago(0), created_at: ago(0) },
  ])
  db.seed('consultations', [
    { id: 'c1', hospital_id: HOSPITAL_ID, patient_id: 'p1', doctor_name: 'Samuel Kimani', speciality: 'General Medicine', diagnosis: 'Type 2 diabetes', disposition: 'Send to Pharmacy', created_at: ago(3) },
    { id: 'c2', hospital_id: HOSPITAL_ID, patient_id: 'p2', doctor_name: 'Dr. Esther Mutua', speciality: 'Emergency', diagnosis: 'DKA', disposition: 'Admit - Inpatient', created_at: ago(0) },
  ])
  db.seed('visits', [
    { id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_number: 'V-1', visit_type: 'OPD', status: 'Completed', admission_payment_method: 'Cash', created_at: ago(3) },
    { id: 'v2', hospital_id: HOSPITAL_ID, patient_id: 'p2', visit_number: 'V-2', visit_type: 'OPD', status: 'Admitted', admission_payment_method: 'SHA', created_at: ago(0) },
  ])
  db.seed('lab_tests', [
    { id: 'l1', hospital_id: HOSPITAL_ID, patient_id: 'p1', patient_name: mary.full_name, visit_id: 'v1', test_type: 'HbA1c', category: 'Chemistry', status: 'Completed', ordered_at: ago(0) },
    { id: 'l2', hospital_id: HOSPITAL_ID, patient_id: 'p1', patient_name: mary.full_name, visit_id: 'v1', test_type: 'Lipid Profile', category: 'Chemistry', status: 'Completed', ordered_at: ago(0) },
    { id: 'l3', hospital_id: HOSPITAL_ID, patient_id: 'p1', patient_name: mary.full_name, visit_id: 'v1', test_type: 'Urinalysis', category: 'Urine', status: 'Completed', ordered_at: ago(0) },
  ])
  return db
}

test('history pages 20 at a time so a long day never breaks the screen', async ({ page }) => {
  const db = setup()
  db.seed('patients', Array.from({ length: 45 }, (_, i) => ({ id: `x${i}`, hospital_id: HOSPITAL_ID, full_name: `Patient Number ${i + 1}` })))
  db.seed('visits', Array.from({ length: 45 }, (_, i) => ({ id: `vx${i}`, hospital_id: HOSPITAL_ID, patient_id: `x${i}`, visit_type: 'OPD', status: 'Completed', created_at: new Date(Date.now() - i * 60000).toISOString() })))
  await db.install(page)
  await page.goto('/#/patients')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const log = page.getByRole('region', { name: 'Visits' })
  await expect(log.locator('tbody tr')).toHaveCount(20)
  await expect(log).toContainText('Page 1 of 3')
  await log.getByRole('button', { name: 'Next' }).click()
  await log.getByRole('button', { name: 'Next' }).click()
  await expect(log).toContainText('Page 3 of 3')
  await expect(log.locator('tbody tr')).toHaveCount(5)
  await expect(log.getByRole('button', { name: 'Next' })).toBeDisabled()
})

test('pharmacy history: last 30 days by default, Today narrows, 7 days finds Mary, search narrows, CSV export', async ({ page }) => {
  await setup().install(page)
  await page.goto('/#/pharmacy')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const log = page.getByRole('region', { name: 'Pharmacy history' })
  const rows = log.getByRole('table', { name: 'Pharmacy history list' }).locator('tbody tr[data-patient]')
  // opens on the last 30 days (earlier visits are never hidden); Today narrows it
  await expect(rows).toHaveCount(2)
  await log.getByRole('button', { name: 'Today' }).click()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('Kevin Ouma Odhiambo')
  await log.getByRole('button', { name: '7 days' }).click()
  await expect(rows).toHaveCount(2)
  await log.getByRole('textbox', { name: 'Search in Pharmacy history' }).fill('RMC-0001')
  // Mary's two drugs are one line; clicking her name shows every drug
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('2 drugs')
  await expect(rows.first()).toContainText('Atova 20 mg × 30, Glucomet 500 mg × 53')
  await expect(rows.first()).toContainText('Daniel Kiprotich')
  await rows.first().getByRole('button', { name: /Mary Wanjiru Kamau/ }).click()
  const items = log.getByRole('table', { name: 'Mary Wanjiru Kamau details' }).locator('tbody tr')
  await expect(items).toHaveCount(2)
  await expect(items.nth(1)).toContainText('Glucomet 500 mg × 53')
  const download = page.waitForEvent('download')
  await log.getByRole('button', { name: 'Export CSV' }).click()
  expect((await download).suggestedFilename()).toMatch(/^pharmacy-history-.*\.csv$/)
})

test('doctors, reception and billing can look back by date', async ({ page }) => {
  await setup().install(page)
  await page.goto('/#/consultation')
  const seen = page.getByRole('region', { name: 'Patients seen' })
  await seen.getByRole('button', { name: '30 days' }).click()
  await expect(seen.locator('tbody tr')).toHaveCount(2)
  await expect(seen).toContainText('Dr. Esther Mutua')
  await expect(seen).not.toContainText('Dr. Dr.')

  await page.goto('/#/patients')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const visits = page.getByRole('region', { name: 'Visits' })
  await visits.getByRole('button', { name: 'All', exact: true }).click()
  await expect(visits.locator('tbody tr')).toHaveCount(2)
  await expect(visits.locator('tbody tr', { hasText: 'Kevin' })).toContainText('SHA')

  // lab: three tests for one visit are one line
  await page.goto('/#/laboratory')
  await page.getByRole('tab', { name: 'History' }).click()
  const lab = page.getByRole('region', { name: 'Lab history' })
  await expect(lab.locator('tbody tr[data-patient]')).toHaveCount(1)
  await expect(lab.locator('tbody tr[data-patient]')).toContainText('3 tests')

  await page.goto('/#/billing')
  await expect(page.getByLabel('Bills from')).toBeVisible()
  await expect(page.getByLabel('Bills to')).toBeVisible()
})
