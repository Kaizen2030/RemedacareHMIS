// A visit stays on the doctor's queue whatever day it started, and the doctor sees every earlier lab report in full.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

test.use({ viewport: { width: 1400, height: 900 } })
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString()

test('yesterday\'s patient back from the lab reaches the doctor with the full lab report', async ({ page }) => {
  const db = new MockSupabase()
  const p = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Mary Wanjiru Kamau', age: 46, gender: 'Female', patient_number: 'RMC-2026-0001' }
  db.seed('patients', [p])
  db.seed('visits', [
    { id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', status: 'Doctor', visit_number: 'V-1', visit_type: 'OPD', lab_requested: true, created_at: daysAgo(1), patients: p },
    { id: 'v2', hospital_id: HOSPITAL_ID, patient_id: 'p2', status: 'Lab', visit_number: 'V-2', visit_type: 'OPD', created_at: daysAgo(9), patients: { id: 'p2', full_name: 'Kevin Ouma', age: 16, gender: 'Male' } },
  ])
  db.seed('lab_tests', [
    { id: 't1', hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_id: 'v1', test_type: 'Fasting Blood Sugar', status: 'Complete', result_value: '9.2 mmol/L', interpretation: 'Abnormal - High', result_notes: 'Fasted 9 hours', ordered_at: daysAgo(1) },
    { id: 't2', hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_id: 'v1', test_type: 'HbA1c', status: 'Pending', ordered_at: daysAgo(1) },
    { id: 't0', hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_id: 'v0', test_type: 'Urea & Electrolytes', status: 'Complete', result_json: { urea: 5.1, creatinine: 68, sodium: 139, potassium: 5.9 }, ordered_at: daysAgo(20) },
  ])
  await db.install(page)
  await page.goto('/#/consultation')
  await expect(page.getByText('1 ready · 1 at lab or imaging')).toBeVisible()
  await expect(page.getByText('Since yesterday')).toBeVisible()
  await expect(page.getByText('At the lab · results pending')).toBeVisible()
  await page.getByText('Mary Wanjiru Kamau').first().click()
  await page.getByRole('button', { name: /Lab Results/ }).click()
  const fbs = page.locator('[data-lab-report="t1"]')
  await expect(fbs).toContainText('9.2 mmol/L')
  await expect(fbs).toContainText('3.9–5.5 mmol/L')
  await expect(fbs).toContainText('High')
  await expect(fbs).toContainText('Fasted 9 hours')
  await expect(page.locator('[data-lab-report="t2"]')).toContainText('Waiting for result')
  const old = page.locator('[data-lab-report="t0"]')
  await expect(old.locator('tr', { hasText: 'Potassium' })).toContainText('3.5–5.1')
  await expect(old.locator('tr', { hasText: 'Potassium' })).toContainText('High')
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/open1.png', fullPage: true })
})

test('a doctor finds any patient by name and reads their history, even years back', async ({ page }) => {
  const db = new MockSupabase()
  const p = { id: 'p9', hospital_id: HOSPITAL_ID, full_name: 'Grace Achieng Otieno', age: 61, gender: 'Female', patient_number: 'RMC-2023-0077', phone: '0722000111' }
  db.seed('patients', [p])
  db.seed('visits', [{ id: 'v9', hospital_id: HOSPITAL_ID, patient_id: 'p9', status: 'Completed', visit_number: 'V-9', visit_type: 'OPD', created_at: daysAgo(400), patients: p }])
  db.seed('consultations', [{ id: 'c9', hospital_id: HOSPITAL_ID, visit_id: 'v9', patient_id: 'p9', doctor_name: 'Kimani', diagnosis: 'Type 2 diabetes', created_at: daysAgo(400) }])
  db.seed('lab_tests', [{ id: 't9', hospital_id: HOSPITAL_ID, patient_id: 'p9', visit_id: 'v9', test_type: 'HbA1c', status: 'Complete', result_value: '8.1 %', interpretation: 'High', ordered_at: daysAgo(400) }])
  await db.install(page)
  await page.goto('/#/consultation')
  await page.getByLabel('Search patients').fill('grace')
  const others = page.getByRole('region', { name: 'Other patients' })
  await others.getByRole('button', { name: /Grace Achieng Otieno/ }).click()
  await expect(page.getByRole('status').filter({ hasText: 'History only' })).toBeVisible()
  await expect(page.getByText('Type 2 diabetes').first()).toBeVisible()
  await expect(page.getByRole('button', { name: /Consultation$/ })).toHaveCount(0)
  await page.getByRole('button', { name: /Lab Results/ }).click()
  await expect(page.locator('[data-lab-report="t9"]')).toContainText('8.1 %')
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/open2.png' })
})

test('actions sit on the tab line; abnormal results are never listed as normal', async ({ page }) => {
  const db = new MockSupabase()
  const p = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Mary Wanjiru Kamau', age: 46, gender: 'Female', patient_number: 'RMC-2026-0001' }
  db.seed('patients', [p])
  db.seed('visits', [{ id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', status: 'Doctor', visit_number: 'V-1', visit_type: 'OPD', created_at: new Date().toISOString(), patients: p }])
  const lab = (id, test_type, more) => ({ id, hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_id: 'v1', test_type, status: 'Complete', ordered_at: new Date().toISOString(), ...more })
  db.seed('lab_tests', [
    lab('a', 'HbA1c', { result_value: '8.4%', interpretation: 'Abnormal - High' }),
    lab('b', 'Creatinine', { result_value: '72', interpretation: 'Normal' }),
    lab('c', 'Lipid Profile', { result_value: 'LDL 3.9 mmol/L' }),
  ])
  await db.install(page)
  await page.goto('/#/consultation')
  await page.getByText('Mary Wanjiru Kamau').first().click()
  // results are back, so the patient opens on Lab Results; the summary is on the Consultation tab
  await expect(page.getByText('Lab Tests — This Visit')).toBeVisible()
  await page.getByRole('button', { name: /^\s*Consultation$/ }).click()
  await expect(page.getByLabel('Abnormal / positive')).toContainText('HbA1c')
  await expect(page.getByLabel('Normal / negative')).toContainText('Creatinine')
  await expect(page.getByLabel('Normal / negative')).not.toContainText('HbA1c')
  await expect(page.getByLabel('Not flagged by the lab — check')).toContainText('Lipid Profile')
  await page.getByRole('button', { name: /Vitals/ }).click()
  await page.getByLabel('Actions: where to send the patient').selectOption('Send to Pharmacy')
  await expect(page.getByRole('radio', { name: 'Send to Pharmacy' })).toHaveAttribute('aria-checked', 'true')
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/actions1.png' })
})
