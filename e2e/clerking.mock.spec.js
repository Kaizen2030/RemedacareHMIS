// Consultation notes in sections: paste a whole note, it lands in the right boxes; earlier visits open section by section.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

test.use({ viewport: { width: 1240, height: 900 } })

test('a pasted note is split into the boxes and the history tab opens by section', async ({ page }) => {
  const db = new MockSupabase()
  const p = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Mary Wanjiru Kamau', age: 46, gender: 'Female', patient_number: 'RMC-2026-0001', chronic_conditions: 'Hypertension' }
  db.seed('patients', [p])
  db.seed('visits', [{ id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', status: 'Doctor', visit_number: 'V-2026-900001', visit_type: 'OPD', chief_complaint: 'Thirst', created_at: new Date().toISOString(), patients: p }])
  db.seed('consultations', [{ id: 'c0', hospital_id: HOSPITAL_ID, visit_id: 'v0', patient_id: 'p1', doctor_name: 'Kimani', diagnosis: 'Candidiasis', history: 'Itching\n\nFamily history: Mother has diabetes', examination_findings: 'Well', created_at: '2026-09-01T09:00:00Z' }])
  await db.install(page)
  await page.goto('/#/consultation')
  await page.getByText('Mary Wanjiru Kamau').first().click()

  await page.getByRole('button', { name: 'Bring background from last visit' }).click()
  await page.getByRole('button', { name: 'Paste full notes' }).click()
  await page.getByRole('textbox', { name: 'Full notes' }).fill('Presenting complaint: polydipsia.\nHistory of presenting illness: gradual onset. Weight loss of 3 kg.\nPast history: 3 pregnancies.\nDrug history: none regularly. Uses herbal tea.\nSocial history: sells vegetables.\nExamination: well, not dehydrated. Feet: pulses present. Eyes: no retinopathy.')
  await page.getByRole('button', { name: 'Split into boxes' }).click()

  const history = page.getByRole('group', { name: 'History', exact: true })
  await expect(history.getByText('Mother has diabetes')).toBeVisible()
  await expect(history.getByText('5 of 6 filled')).toBeVisible()
  await history.getByRole('button', { name: /Past history/ }).click()
  await expect(history.getByRole('textbox', { name: 'Past history' })).toHaveValue('3 pregnancies.')
  await expect(page.getByRole('group', { name: 'Examination', exact: true }).getByText('pulses present.')).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/clerk1.png' })
  if (process.env.SHOT) { await history.scrollIntoViewIfNeeded(); await history.evaluate((el) => el.scrollIntoView({ block: 'start' })); await page.screenshot({ path: 'test-results/clerk2.png' }) }

  await page.getByRole('button', { name: /📁 History/ }).click()
  const earlier = page.getByRole('group', { name: 'Clinical notes' })
  await earlier.getByRole('button', { name: /Family history/ }).click()
  await expect(earlier.getByRole('button', { name: /Family history/ })).toHaveAttribute('aria-expanded', 'true')
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/clerk3.png' })
})
