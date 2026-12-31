// Central and sub-pharmacies: the chief pharmacist gives a place its standard drug list and fills it from the main pharmacy.
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

test.use({ viewport: { width: 1440, height: 900 } })

function setup() {
  const db = new MockSupabase()
  db.seed('stock_locations', [{ id: 's1', hospital_id: HOSPITAL_ID, name: 'Emergency pharmacy', kind: 'satellite', departments: ['Emergency'], active: true }])
  db.seed('pharmacy_inventory', [
    { id: 'i1', hospital_id: HOSPITAL_ID, drug_name: 'Normal Saline (Abacus) 0.9%', quantity_in_stock: 100, selling_price: 120 },
    { id: 'i2', hospital_id: HOSPITAL_ID, drug_name: 'Actrapid 100IU/ml', generic_name: 'Soluble insulin', quantity_in_stock: 3, selling_price: 900 },
    { id: 'i3', hospital_id: HOSPITAL_ID, drug_name: 'Mixtard 30/70', generic_name: 'Insulin isophane', quantity_in_stock: 9, selling_price: 950 },
  ])
  db.rpcs.pharm_is_staff = () => true
  return db
}

test('a sub-pharmacy gets its standard drug list in one click', async ({ page }) => {
  const db = setup()
  await db.install(page)
  const posted = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/ward_stock')) posted.push(r.postDataJSON()) })
  await page.goto('/#/pharmacy-controls')
  await page.getByRole('button', { name: 'Drug list' }).click()
  await expect(page.getByLabel('Standard list')).toHaveValue('emergency')
  await page.getByRole('button', { name: 'Add this list' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Emergency / casualty list: 2 drugs added' })).toBeVisible()
  const rows = posted.flat()
  expect(rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ ward: 'Emergency pharmacy', inventory_id: 'i1', par_level: 30 }),
    expect.objectContaining({ ward: 'Emergency pharmacy', inventory_id: 'i2', par_level: 5 }),
  ]))
  expect(rows.some((r) => r.inventory_id === 'i3')).toBe(false)   // premixed insulin is not the emergency insulin
  await expect(page.getByText('Not in Drug Inventory yet')).toBeVisible()
})

test('fill up sends what is missing, never more than the main pharmacy has', async ({ page }) => {
  const db = setup()
  db.seed('ward_stock', [
    { id: 'w1', hospital_id: HOSPITAL_ID, ward: 'Emergency pharmacy', inventory_id: 'i1', drug_name: 'Normal Saline (Abacus) 0.9%', par_level: 30, quantity: 10, active: true },
    { id: 'w2', hospital_id: HOSPITAL_ID, ward: 'Emergency pharmacy', inventory_id: 'i2', drug_name: 'Actrapid 100IU/ml', par_level: 5, quantity: 0, active: true },
  ])
  let sent = null
  db.rpcs.stock_send = (body) => { sent = body; return null }
  await db.install(page)
  await page.goto('/#/pharmacy-controls')
  await page.getByRole('button', { name: 'Drug list' }).click()
  await page.getByRole('button', { name: 'Fill up from Main pharmacy' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Sent 2 drugs from Main pharmacy to Emergency pharmacy' })).toBeVisible()
  expect(sent).toEqual(expect.objectContaining({ p_from: 'Main pharmacy', p_to: 'Emergency pharmacy', p_lines: [{ inventory_id: 'i1', quantity: 20 }, { inventory_id: 'i2', quantity: 3 }] }))
  await expect(page.getByText('Main pharmacy is short of: Actrapid 100IU/ml')).toBeVisible()
})

test('set up this hospital: pharmacies for each service and each ward', async ({ page }) => {
  const db = setup()
  db.seed('wards', [{ id: 'w1', hospital_id: HOSPITAL_ID, name: 'ICU' }, { id: 'w2', hospital_id: HOSPITAL_ID, name: 'Surgical Ward' }])
  await db.install(page)
  const added = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rest/v1/stock_locations')) added.push(r.postDataJSON()) })
  page.on('dialog', (d) => d.accept())
  await page.goto('/#/pharmacy-controls')
  await page.getByRole('tab', { name: 'Pharmacies & places' }).click()
  await page.getByRole('button', { name: 'Set up this hospital' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Set up:' })).toBeVisible()
  const names = added.flat().map((p) => p.name)
  expect(names).toEqual(expect.arrayContaining(['Outpatient pharmacy', 'Maternity pharmacy', 'ICU', 'Surgical Ward', 'Theatre']))
  expect(names).not.toContain('Emergency pharmacy')   // already there: changed, not added twice
  expect(added.flat().find((p) => p.name === 'ICU')).toEqual(expect.objectContaining({ kind: 'satellite', departments: ['ICU'] }))
})
