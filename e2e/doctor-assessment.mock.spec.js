// "See patient" in the queue opens the note in sections, keeps a draft when closed, and saves a full consultation.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

function setup() {
  const db = new MockSupabase()
  const p = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Kevin Ouma Odhiambo', age: 16, gender: 'Male', patient_number: 'P-1', chronic_conditions: 'Type 1 diabetes' }
  db.seed('patients', [p])
  db.seed('visits', [{ id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', patients: p, status: 'Doctor', priority: 'Emergency', visit_type: 'Emergency', visit_number: 'V-2026-900002', chief_complaint: 'Vomiting and fast breathing', created_at: new Date().toISOString() }])
  db.seed('consultations', [{ id: 'c0', hospital_id: HOSPITAL_ID, visit_id: 'v0', patient_id: 'p1', doctor_name: 'Kimani', diagnosis: 'Type 1 diabetes', history: 'Review\n\nFamily history: Aunt has thyroid disease', created_at: '2026-09-01T09:00:00Z' }])
  return db
}

test('See patient: fill sections, close and reopen, then send to the lab', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 900 })
  const db = setup()
  let saved = null
  await db.install(page)
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/consultations(\?|$)/.test(r.url())) saved = r.postDataJSON() })
  await page.goto('/#/patients')
  await page.getByRole('button', { name: 'See patient' }).first().click()
  const box = page.getByRole('dialog', { name: 'Doctor Assessment' })
  await expect(box.getByLabel('Presenting Complaint')).toHaveValue('Vomiting and fast breathing')
  await box.getByRole('button', { name: 'Bring background from last visit' }).click()
  const history = box.getByRole('group', { name: 'History', exact: true })
  await expect(history.getByText('Aunt has thyroid disease')).toBeVisible()
  await history.getByRole('button', { name: /Drug history/ }).click()
  await history.getByRole('textbox', { name: 'Drug history' }).fill('Missed insulin for 2 days')
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/da1.png' })

  await box.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(box).toBeHidden()
  await page.getByRole('button', { name: 'See patient' }).first().click()
  await expect(box.getByText('Missed insulin for 2 days')).toBeVisible()

  await box.getByLabel('Doctor Name *').fill('Samuel Kimani')
  await box.getByLabel('Diagnosis', { exact: true }).fill('Diabetic ketoacidosis')
  await box.getByRole('button', { name: 'Lab Tests' }).click()
  await expect(box).toBeHidden()
  const row = Array.isArray(saved) ? saved[0] : saved
  expect(row).toMatchObject({ visit_id: 'v1', diagnosis: 'Diabetic ketoacidosis', disposition: 'Send to Lab', doctor_name: 'Samuel Kimani' })
  expect(row.history).toContain('Drug history: Missed insulin for 2 days')
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('consultation-draft')))).toEqual([])
})

test('Full consultation carries the notes over', async ({ page }) => {
  await page.setViewportSize({ width: 1300, height: 900 })
  await setup().install(page)
  await page.goto('/#/patients')
  await page.getByRole('button', { name: 'See patient' }).first().click()
  const box = page.getByRole('dialog', { name: 'Doctor Assessment' })
  await box.getByLabel('Diagnosis', { exact: true }).fill('Diabetic ketoacidosis')
  await box.getByRole('button', { name: 'Full consultation' }).click()
  await expect(page.getByPlaceholder('e.g. Malaria, Pneumonia, UTI...')).toHaveValue('Diabetic ketoacidosis')
})

test('the popup fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await setup().install(page)
  await page.goto('/#/patients')
  await page.getByRole('button', { name: /Doctor$/ }).last().click()
  const box = page.getByRole('dialog', { name: 'Doctor Assessment' })
  await expect(box.getByRole('button', { name: 'Completed (Go Home)' })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/da2.png' })
  const send = await box.getByRole('button', { name: 'Completed (Go Home)' }).boundingBox()
  expect(send.y + send.height).toBeLessThan(844 - 60) // clear of the bottom menu
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
})
