// Billing by patient: one row each however many visits, pages of 20, the whole history on click, and insurance shown
// as billed to the insurer, never as cash owed. Pharmacy starts the dispense on the patient's own payer.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

test.use({ viewport: { width: 1440, height: 900 } })
const ago = (d) => new Date(Date.now() - d * 86400000).toISOString()

function setup() {
  const db = new MockSupabase()
  const mary = { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Mary Wanjiru Kamau', patient_no: 'RMC-0001', phone: '0700000101' }
  const kevin = { id: 'p2', hospital_id: HOSPITAL_ID, full_name: 'Kevin Ouma Odhiambo', patient_no: 'RMC-0002', phone: '0700000201', sha_member_no: 'SHA-9000201', insurer: 'SHA' }
  const many = Array.from({ length: 30 }, (_, i) => ({ id: `x${i}`, hospital_id: HOSPITAL_ID, full_name: `Patient Number ${i + 1}` }))
  db.seed('patients', [mary, kevin, ...many])
  const bill = (id, p, more) => ({ id, hospital_id: HOSPITAL_ID, patient_id: p.id, patient_name: p.full_name, invoice_no: `INV-${id}`, amount_kes: 500, paid_kes: 0, balance_kes: 500, status: 'Pending', payment_method: 'Cash', services: 'Consultation', created_at: ago(0), ...more })
  db.seed('invoices', [
    bill('m1', mary, { visit_id: 'v1', status: 'Paid', paid_kes: 500, balance_kes: 0, created_at: ago(0.2) }),
    bill('m2', mary, { visit_id: 'v1', amount_kes: 300, balance_kes: 300, services: JSON.stringify([{ label: 'Metformin 500mg', qty: 53, total: 200 }, { label: 'Atorvastatin 20mg', qty: 30, total: 100 }]) }),
    bill('m4', mary, { visit_id: 'v2', amount_kes: 400, balance_kes: 400, services: 'Full haemogram', notes: '[source:laboratory]' }),
    bill('m3', mary, { visit_id: 'v2', status: 'Paid', paid_kes: 500, balance_kes: 0, created_at: ago(0.1) }),
    bill('k1', kevin, { visit_id: 'v3', payment_method: 'SHA', insurer: 'SHA', amount_kes: 4000, balance_kes: 4000 }),
    ...many.map((p, i) => bill(`n${i}`, p, { status: 'Paid', paid_kes: 500, balance_kes: 0, created_at: ago(2) })),
    // a ward patient's drugs: on the running bill, not at the cashier until the final bill
    bill('w1', many[0], { visit_id: 'v9', created_at: ago(3), notes: 'WF|pharmacy|R1|v9|[Inpatient running bill] Pharmacy receipt' }),
  ])
  // how Mary paid: cash at reception, M-Pesa on the second visit
  db.seed('payments', [
    { id: 'pay1', hospital_id: HOSPITAL_ID, invoice_id: 'm1', kind: 'payment', method: 'cash', amount: 500, status: 'completed', completed_at: ago(0.2) },
    { id: 'pay2', hospital_id: HOSPITAL_ID, invoice_id: 'm3', kind: 'payment', method: 'mpesa_manual', amount: 500, status: 'completed', completed_at: ago(0.1) },
    { id: 'pay3', hospital_id: HOSPITAL_ID, invoice_id: 'zz', kind: 'payment', method: 'card_pos', amount: 900, status: 'completed', completed_at: ago(0.1) },
  ])
  return db
}

test('one row per patient, pages of 20, the whole history on click; insurance is billed, not owed', async ({ page }) => {
  await setup().install(page)
  await page.goto('/#/billing')
  const list = page.getByRole('table', { name: 'Patients billing' })
  await expect(list.locator('tbody tr', { hasText: 'Mary Wanjiru Kamau' })).toHaveCount(1)
  await expect(page.getByText('1–20 of 32 patients')).toBeVisible()
  // the cashier queue: Mary once, however many departments billed her; open her to pay each bill
  const waiting = page.getByRole('region', { name: 'Waiting to pay' })
  await expect(waiting.locator('[data-waiting="Mary Wanjiru Kamau"]')).toHaveCount(1)
  await expect(waiting).toContainText('KES 700')
  await expect(waiting).not.toContainText('Patient Number 1')
  // just the name until opened; a search opens her and shows each department and what it billed
  await expect(waiting.getByRole('list', { name: 'Bills for Mary Wanjiru Kamau' })).toHaveCount(0)
  await expect(waiting).not.toContainText('Metformin')
  await waiting.getByRole('textbox', { name: 'Find in waiting to pay' }).fill('mary')
  const maryBills = waiting.getByRole('list', { name: 'Bills for Mary Wanjiru Kamau' }).getByRole('listitem')
  await expect(maryBills).toHaveCount(2)
  await expect(maryBills.filter({ hasText: 'Metformin 500mg × 53' })).toContainText('Take payment')
  await expect(maryBills.filter({ hasText: 'Full haemogram' })).toContainText('Lab')
  await waiting.getByRole('textbox', { name: 'Find in waiting to pay' }).fill('')
  await waiting.getByRole('button', { name: /Mary Wanjiru Kamau/ }).click()
  await expect(maryBills).toHaveCount(2)
  await expect(list.locator('tbody tr').first()).toContainText('Mary Wanjiru Kamau') // owes money, so first
  await expect(list.locator('tbody tr', { hasText: 'Kevin Ouma Odhiambo' })).toContainText('SHA')
  await expect(list.locator('tbody tr', { hasText: 'Kevin Ouma Odhiambo' })).toContainText('Nothing')

  await list.getByRole('button', { name: 'Mary Wanjiru Kamau' }).click()
  const panel = page.getByRole('complementary', { name: 'Patient billing' })
  await expect(panel).toContainText('4 bills, all dates')
  await expect(panel).toContainText('Patient owes KES 700')
  // all departments summed: one list of how she paid
  const paidBy = panel.getByRole('list', { name: 'Paid by' })
  await expect(paidBy.getByRole('listitem')).toHaveCount(2)
  await expect(paidBy).toContainText('Cash KES 500')
  await expect(paidBy).toContainText('M-Pesa KES 500')
  await expect(panel.locator('[data-bill="INV-m2"]')).toContainText('Metformin 500mg × 53')
  await expect(panel.locator('[data-bill="INV-m2"]').getByRole('button', { name: 'Take payment' })).toBeVisible()
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/bill1.png' })

  await page.getByPlaceholder('Search patient, invoice no, visit, services...').fill('0700000201')
  await expect(list.locator('tbody tr')).toHaveCount(1)
  await list.getByRole('button', { name: 'Kevin Ouma Odhiambo' }).click()
  const k = page.getByRole('complementary', { name: 'Patient billing' }).locator('[data-bill="INV-k1"]')
  await expect(k).toContainText('Billed to SHA')
  await expect(page.getByRole('list', { name: 'Paid by' })).toContainText('SHA (billed) KES 4,000')
  await expect(k).toContainText('claimed from SHA')
  await expect(k.getByRole('button', { name: 'Take payment' })).toHaveCount(0)
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/bill2.png' })

  await page.getByRole('button', { name: 'All bills' }).click()
  await expect(page.getByRole('table', { name: 'All bills' }).locator('tbody tr', { hasText: 'INV-k1' })).toContainText('Billed to SHA')
})

test('pharmacy: an SHA patient is billed to SHA and stays open after approving', async ({ page }) => {
  const db = setup()
  db.seed('visits', [{ id: 'v3', hospital_id: HOSPITAL_ID, patient_id: 'p2', status: 'Prescription', visit_number: 'V-3', payment_method: 'SHA', created_at: ago(0) }])
  db.seed('visits', [{ id: 'v3', hospital_id: HOSPITAL_ID, patient_id: 'p2', status: 'Prescription', visit_type: 'OPD', admission_payment_method: 'SHA', created_at: ago(0) }])
  db.seed('staff', [{ id: 's1', hospital_id: HOSPITAL_ID, full_name: 'Daniel Kiprotich', role: 'Pharmacist', department: 'Pharmacy', status: 'Active' }])
  db.seed('pharmacy_inventory', [{ id: 'i9', hospital_id: HOSPITAL_ID, drug_name: 'Insulin', generic_name: 'Insulin', quantity_in_stock: 20, selling_price: 900, is_active: true }])
  db.seed('prescriptions', [{ id: 'rx9', hospital_id: HOSPITAL_ID, patient_id: 'p2', visit_id: 'v3', patient_name: 'Kevin Ouma Odhiambo', drug_name: 'Insulin', dosage: '10 units', frequency: 'Twice daily', duration: '30 days', quantity: 1, status: 'Pending', created_at: ago(0), visits: { id: 'v3', admission_payment_method: 'SHA' } }])
  const posted = []
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/invoices/.test(r.url())) posted.push(r.postDataJSON()) })
  await db.install(page)
  await page.goto('/#/pharmacy')
  await page.getByRole('table', { name: 'Pharmacy patients' }).getByRole('row', { name: /Kevin Ouma Odhiambo/ }).click()
  const work = page.getByRole('region', { name: 'Pharmacy patient' })
  // the payer can be asked and changed at this desk; it starts on the visit's payer
  await expect(work.getByRole('combobox', { name: 'Pays by' })).toHaveValue('SHA')
  await expect(work).toContainText('Billed to')
  await work.getByRole('group', { name: 'Actions' }).getByRole('button', { name: /Approve/ }).click()
  // approved: the Pending tab no longer lists Kevin, but his page stays open with the next step
  await expect(work.getByRole('group', { name: 'Actions' }).getByRole('button', { name: /Bill SHA & dispense/ })).toBeVisible()
  await work.getByRole('button', { name: /Bill SHA & dispense/ }).click()
  await expect(page.getByRole('combobox').filter({ hasText: 'SHA' }).first()).toHaveValue('SHA')
  // no batch records for insulin: dispensing goes by the stock count, not "FEFO batches can only cover 0"
  const who = page.locator('select').filter({ hasText: 'Select pharmacist' }).last()
  await who.selectOption((await who.locator('option').allTextContents()).find((o) => o.includes('Daniel')))
  await page.locator('#release-code').fill('RELEASE')
  await page.getByRole('button', { name: /Release and bill SHA/ }).click()
  // no SHA stop at the counter: served now, claims sorted on the SHA screen; the bill notes what to check
  await expect(page.getByText('SHA Reimbursement Risk')).toHaveCount(0)
  await expect(page.getByText(/FEFO batches/)).toHaveCount(0)
  await expect.poll(() => db.tables.prescriptions.find((rx) => rx.id === 'rx9').status, { timeout: 20000 }).toBe('Released')
  // the pharmacy bill goes to SHA, not to the cashier
  await expect.poll(() => posted.some((inv) => inv.patient_id === 'p2' && inv.insurer === 'SHA' && /Insulin/.test(inv.services || '') && /For SHA claim check: Insulin/.test(inv.notes || ''))).toBe(true)
  // nothing left for this outpatient (drugs out, SHA bill is a claim): the visit closes by itself
  await expect.poll(() => db.tables.visits.find((v) => v.id === 'v3').status, { timeout: 20000 }).toBe('Completed')
})

test('ward patient: drugs go to the ward on the running bill, no cashier stop; the visit stays admitted', async ({ page }) => {
  const db = setup()
  db.seed('patients', [{ id: 'p3', hospital_id: HOSPITAL_ID, full_name: 'Agnes Wairimu Ward', patient_no: 'RMC-0003' }])
  db.seed('visits', [{ id: 'v5', hospital_id: HOSPITAL_ID, patient_id: 'p3', status: 'Admitted', visit_type: 'IPD', admission_payment_method: 'Cash', created_at: ago(1) }])
  db.seed('staff', [{ id: 's1', hospital_id: HOSPITAL_ID, full_name: 'Daniel Kiprotich', role: 'Pharmacist', department: 'Pharmacy', status: 'Active' }])
  db.seed('pharmacy_inventory', [{ id: 'i5', hospital_id: HOSPITAL_ID, drug_name: 'Ceftriaxone 1g', generic_name: 'Ceftriaxone', quantity_in_stock: 40, selling_price: 300, is_active: true }])
  db.seed('prescriptions', [{ id: 'rx5', hospital_id: HOSPITAL_ID, patient_id: 'p3', visit_id: 'v5', patient_name: 'Agnes Wairimu Ward', drug_name: 'Ceftriaxone 1g', dosage: '1 g', frequency: 'Once daily', duration: '5 days', quantity: 5, status: 'Pending', created_at: ago(0) }])
  const posted = []
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/invoices/.test(r.url())) posted.push(r.postDataJSON()) })
  await db.install(page)
  await page.goto('/#/pharmacy')
  await page.getByRole('table', { name: 'Pharmacy patients' }).getByRole('row', { name: /Agnes Wairimu Ward/ }).click()
  const work = page.getByRole('region', { name: 'Pharmacy patient' })
  await work.getByRole('group', { name: 'Actions' }).getByRole('button', { name: /Approve/ }).click()
  await work.getByRole('button', { name: /Dispense to ward · running bill/ }).click()
  const who = page.locator('select').filter({ hasText: 'Select pharmacist' }).last()
  await who.selectOption((await who.locator('option').allTextContents()).find((o) => o.includes('Daniel')))
  await page.locator('#release-code').fill('RELEASE')
  await page.getByRole('button', { name: /Release to ward · running bill/ }).click()
  await expect.poll(() => db.tables.prescriptions.find((rx) => rx.id === 'rx5').status, { timeout: 20000 }).toBe('Released')
  // one bill, on the running bill (the cashier sees it at the final bill)
  await expect.poll(() => posted.filter((inv) => inv.patient_id === 'p3').map((inv) => /\[Inpatient running bill\]/.test(inv.notes || ''))).toEqual([true])
  await page.waitForTimeout(1500)
  expect(db.tables.visits.find((v) => v.id === 'v5').status).toBe('Admitted')
})

test('discharge: final bill adds bed-days and sends the running bill to the cashier; cash owed blocks discharge', async ({ page }) => {
  const db = new MockSupabase()
  const agnes = { id: 'p3', hospital_id: HOSPITAL_ID, full_name: 'Agnes Wairimu Ward', patient_no: 'RMC-0003' }
  const visit = { id: 'v5', hospital_id: HOSPITAL_ID, patient_id: 'p3', status: 'Admitted', visit_type: 'IPD', admission_payment_method: 'Cash', created_at: ago(2) }
  db.seed('patients', [agnes])
  db.seed('visits', [visit])
  db.seed('wards', [{ id: 'w1', hospital_id: HOSPITAL_ID, name: 'General Ward', ward_type: 'General', total_beds: 1, created_at: ago(30) }])
  db.seed('beds', [{ id: 'b1', hospital_id: HOSPITAL_ID, ward_id: 'w1', bed_number: 'GW-01', status: 'Occupied', patient_id: 'p3', visit_id: 'v5', admitted_at: ago(2.5), patients: agnes, visits: visit }])
  db.seed('charge_codes', [{ id: 'c1', hospital_id: HOSPITAL_ID, code: 'BED-GENERAL', name: 'General Ward', unit_price_kes: 2000 }])
  db.seed('invoices', [{ id: 'r1', hospital_id: HOSPITAL_ID, patient_id: 'p3', visit_id: 'v5', patient_name: agnes.full_name, invoice_no: 'INV-r1', amount_kes: 1500, paid_kes: 0, balance_kes: 1500, status: 'Pending', payment_method: 'Cash', services: 'Ceftriaxone 1g × 5', notes: 'WF|pharmacy|R1|v5|[Inpatient running bill] Pharmacy receipt', created_at: ago(1) }])
  const posted = []
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/invoices/.test(r.url())) posted.push(r.postDataJSON()) })
  await db.install(page)
  await page.goto('/#/wards')
  await page.getByText('General Ward').first().click()
  await page.locator('button[title*="Agnes Wairimu Ward"]').first().click()
  await page.getByRole('button', { name: 'Start discharge' }).click()
  const bill = page.getByRole('region', { name: 'Final bill' })
  await expect(bill).toContainText('Running bill KES 1,500')
  await expect(page.getByRole('button', { name: /Confirm Discharge/ })).toBeDisabled()
  await bill.getByRole('button', { name: 'Make final bill' }).click()
  // bed-days billed to the visit payer; the ward drugs now go to the cashier
  await expect.poll(() => posted.some((inv) => inv.visit_id === 'v5' && inv.payment_method === 'Cash' && inv.amount_kes === 6000)).toBe(true)
  await expect.poll(() => db.tables.invoices.find((inv) => inv.id === 'r1').notes).toContain('[Inpatient final bill]')
  await expect(page.getByRole('button', { name: /Confirm Discharge/ })).toBeDisabled()
  if (process.env.SHOT) await page.screenshot({ path: 'test-results/ward1.png' })
})
