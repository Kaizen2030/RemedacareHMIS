// The lab lists patients, not tests: one row each, pages of 20, and a click shows that patient's tests with results and ranges.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

function setup(extra = 0) {
  const db = new MockSupabase()
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString()
  const p = (id, full_name, age, gender) => ({ id, hospital_id: HOSPITAL_ID, full_name, age, gender, patient_number: `RMC-${id}` })
  const t = (id, patient, test_type, category, more = {}) => ({ id, hospital_id: HOSPITAL_ID, patient_id: patient.id, patient_name: patient.full_name, visit_id: `v-${patient.id}`, test_type, category, status: 'Pending', priority: 'Routine', source: 'Doctor', ordered_at: ago(30), ...more })
  const mary = p('p1', 'Mary Wanjiru Kamau', 46, 'Female'), kevin = p('p2', 'Kevin Ouma Odhiambo', 16, 'Male')
  const many = Array.from({ length: extra }, (_, i) => p(`x${i}`, `Patient Number ${i + 1}`, 30, 'Female'))
  db.seed('patients', [mary, kevin, ...many])
  db.seed('lab_tests', [
    t('t1', mary, 'HbA1c', 'Biochemistry', { status: 'Complete', sample_status: 'Resulted', result_value: '9.8 %', interpretation: 'Abnormal - High', performed_by: 'Amina' }),
    t('t2', mary, 'Urea & Electrolytes', 'Biochemistry', { status: 'Complete', sample_status: 'Resulted', result_json: { urea: 5.1, creatinine: 68, sodium: 139, potassium: 5.9 }, result_text: 'Urea: 5.1 mmol/L' }),
    t('t3', mary, 'Lipid Profile', 'Biochemistry'),
    t('t4', mary, 'Urine Albumin:Creatinine Ratio (UACR)', 'Urinalysis'),
    t('t5', mary, 'Full Blood Count (FBC)', 'Haematology', { status: 'In Progress', sample_status: 'In Progress' }),
    t('t6', kevin, 'Blood Ketones', 'Biochemistry', { priority: 'STAT', ordered_at: ago(10) }),
    t('t7', kevin, 'Random Blood Sugar', 'Biochemistry', { priority: 'STAT', ordered_at: ago(10) }),
    ...many.flatMap((x, i) => [t(`a${i}`, x, 'HbA1c', 'Biochemistry'), t(`b${i}`, x, 'Lipid Profile', 'Biochemistry')]),
  ])
  return db
}
const tab = (page) => page.getByRole('tab', { name: 'Tests' }).click()

test('one row per patient; a click shows tests, results and normal ranges', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 })
  await setup().install(page)
  await page.goto('/#/laboratory')
  await tab(page)
  await expect(page.locator('tr', { hasText: 'Mary Wanjiru Kamau' })).toHaveCount(1)
  await expect(page.locator('tbody tr').first()).toContainText('Kevin Ouma Odhiambo') // STAT first
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/lab1.png' })
  await page.getByRole('button', { name: 'Mary Wanjiru Kamau' }).click()
  const panel = page.getByRole('complementary', { name: 'Patient lab tests' })
  await expect(panel).toContainText('2 of 5 tests done')
  const hba1c = panel.locator('[data-lab-test="t1"]')
  await expect(hba1c).toContainText('9.8 %')
  await expect(hba1c).toContainText('Below 5.7%')
  await expect(hba1c).toContainText('High')
  await expect(panel.locator('tr', { hasText: 'Potassium' })).toContainText('3.5–5.1')
  await expect(panel.locator('tr', { hasText: 'Potassium' })).toContainText('High')
  await expect(panel.locator('[data-lab-test="t4"]')).toContainText('Below 3 mg/mmol')
  await expect(panel.getByRole('region', { name: 'Done' }).getByRole('article')).toHaveCount(2)
  await expect(panel.getByRole('region', { name: 'Still to do' }).getByRole('article')).toHaveCount(3)
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/lab2.png' })

  await panel.locator('[data-lab-test="t5"]').getByRole('button', { name: 'Enter result' }).click()
  await expect(page.locator('#lab-reference-range')).toBeVisible()
})

test('all samples of a patient are collected in one press', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 })
  await setup().install(page)
  await page.goto('/#/laboratory')
  await tab(page)
  await page.getByRole('button', { name: 'Kevin Ouma Odhiambo' }).click()
  const sent = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/lab_tests'))
  await page.getByRole('button', { name: 'All 2 samples collected' }).click()
  const request = await sent
  expect(decodeURIComponent(request.url())).toContain('id=in.(t6,t7)')
  expect(request.postDataJSON()).toMatchObject({ sample_status: 'Collected' })
})

test('500 patients stay on pages of 20, and search finds one', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await setup(498).install(page)
  await page.goto('/#/laboratory')
  await tab(page)
  await expect(page.getByText('1–20 of 500 patients')).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(20)
  await page.getByLabel('Search lab orders').fill('RMC-x431')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody tr')).toContainText('Patient Number 432')
})

test('the lab fits a phone: the patient opens full width with a way back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup().install(page)
  await page.goto('/#/laboratory')
  const picker = page.getByRole('tab', { name: 'Tests' })
  if (await picker.isVisible()) await picker.click()
  else await page.locator('select').filter({ hasText: 'Tests' }).first().selectOption({ label: 'Tests' })
  await page.getByRole('button', { name: 'Mary Wanjiru Kamau' }).click()
  const panel = page.getByRole('complementary', { name: 'Patient lab tests' })
  await expect(panel).toBeVisible()
  if (process.env.SHOT) { await panel.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/lab3.png' }) }
  expect(await panel.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: '← All patients' }).click()
  await expect(page.getByRole('button', { name: 'Kevin Ouma Odhiambo' })).toBeVisible()
})
