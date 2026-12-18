// Clicking a patient in the queue opens a roomy side panel with the vitals; the list stays readable beside it.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

for (const [width, height] of [[1900, 950], [1280, 800]]) {
  test(`queue and patient panel share the width at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const db = new MockSupabase()
    const ago = (m) => new Date(Date.now() - m * 60000).toISOString()
    const pts = [
      { id: 'p1', full_name: 'Kevin Ouma Odhiambo', age: 16, gender: 'Male', chronic_conditions: 'Type 1 diabetes' },
      { id: 'p2', full_name: 'Samuel Mutiso Musyoka', age: 55, gender: 'Male', chronic_conditions: 'Type 2 diabetes, Angina' },
      { id: 'p3', full_name: 'Mary Wanjiru Kamau', age: 46, gender: 'Female' },
    ].map((p) => ({ ...p, hospital_id: HOSPITAL_ID, patient_number: p.id }))
    db.seed('patients', pts)
    db.seed('visits', pts.map((p, i) => ({ id: `v${i}`, hospital_id: HOSPITAL_ID, patient_id: p.id, patients: p, status: i === 2 ? 'Lab' : 'Doctor', priority: i ? 'Normal' : 'Emergency', visit_type: i ? 'OPD' : 'Emergency', visit_number: `V-2026-90000${i}`, assigned_doctor_name: i === 2 ? 'Samuel Kimani' : null, chief_complaint: ['Vomiting, abdominal pain and fast breathing since morning, very thirsty', 'Burning feet at night for 6 months, dizzy when standing', 'Thirst and passing urine at night for 2 months'][i], created_at: ago(90) })))
    db.seed('vitals', [{ id: 'vt', hospital_id: HOSPITAL_ID, visit_id: 'v1', patient_id: 'p2', blood_sugar: 9.8, pulse_bpm: 88, respiratory_rate: 16, bp_systolic: 148, bp_diastolic: 86, temperature_c: 36.5, oxygen_sat: 98, recorded_by: 'Esther Wambui', recorded_at: ago(60) }])
    await db.install(page)
    await page.goto('/#/patients')
    const row = page.locator('tr', { hasText: 'Samuel Mutiso Musyoka' })
    await expect(row).toBeVisible()
    if (process.env.SHOT) await page.screenshot({ path: `test-results/q${width}-closed.png` })
    await row.click()
    const panel = page.getByRole('complementary', { name: 'Patient details' })
    await expect(panel.getByText('148/86')).toBeVisible()
    const board = await page.locator('[data-queue-board]').boundingBox()
    const box = await panel.boundingBox()
    if (process.env.SHOT) { await row.scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/q${width}-open.png` }) }
    expect(box.width / board.width).toBeGreaterThan(0.25)
    expect(box.x + box.width).toBeLessThanOrEqual(board.x + board.width + 1)
    await expect(page.locator('tr', { hasText: 'Mary Wanjiru Kamau' }).getByText('Dr. Samuel Kimani')).toBeVisible()
  })
}
