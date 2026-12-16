// Importing a drug list: preview, save, and importing the same file again must not create doubles.
// INVENTORY_CSV=<file> runs it on a real list instead of the two sample drugs.
const fs = require('fs')
const { test, expect } = require('@playwright/test')
const { MockSupabase } = require('./support/mockSupabase')

const SAMPLE = `Drug Name,Generic,Strength,Whole Packs,Loose Pieces,Pack Size,Whole-Pack Price,Controlled,Cold Chain
Amaryl,Glimepiride,1 mg,10,0,30,1000,No,No
Amaryl,Glimepiride,4 mg,2,5,30,"2,400",No,No`

test('a drug list imports once, and again without doubling', async ({ page }) => {
  const db = new MockSupabase()
  const stock = []
  db.seed('pharmacy_inventory', stock)
  await db.install(page)
  await page.route('**/rest/v1/pharmacy_inventory*', async (route) => {
    const request = route.request()
    if (request.method() === 'POST') [request.postDataJSON()].flat().forEach((row) => stock.push({ id: `n${String(stock.length).padStart(5, '0')}`, ...row }))
    if (request.method() !== 'GET') return route.fallback()
    const url = new URL(request.url())
    const from = Number(url.searchParams.get('offset') || 0)
    const rows = stock.slice(from, from + Math.min(Number(url.searchParams.get('limit') || 1000), 1000))
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rows) })
  })
  const real = process.env.INVENTORY_CSV
  const file = { name: 'drugs.csv', mimeType: 'text/csv', buffer: real ? fs.readFileSync(real) : Buffer.from(SAMPLE) }
  const total = real ? file.buffer.toString().trim().split('\n').length - 1 : 2

  await page.goto('/#/inventory')
  const input = page.locator('input[type=file][accept=".csv,.xlsx"]')
  await input.setInputFiles(file)
  const dialog = page.getByRole('dialog', { name: 'Import drugs' })
  await dialog.getByRole('button', { name: /^Import/ }).click()
  await expect(dialog).toBeHidden({ timeout: 40000 })
  expect(stock).toHaveLength(total)
  expect(stock.find((r) => r.drug_name === 'Amaryl 4 mg')).toBeTruthy()
  if (!real) expect(stock[1].quantity_in_stock).toBe(65)

  const before = JSON.stringify(stock.map((r) => r.quantity_in_stock))
  await input.setInputFiles(file)
  await dialog.getByRole('button', { name: /^(Import|Update)/ }).click()
  await expect(dialog).toBeHidden({ timeout: 40000 })
  expect(stock).toHaveLength(total)
  expect(JSON.stringify(stock.map((r) => r.quantity_in_stock))).toBe(before)
  await page.screenshot({ path: 'test-results/inventory-import.png' })
})
