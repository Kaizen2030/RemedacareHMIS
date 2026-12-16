// A drug photo can be dropped anywhere on the Add Drug form; other files are refused and the form stays open.
const { test, expect } = require('@playwright/test')
const { MockSupabase } = require('./support/mockSupabase')

test('drag a drug photo onto the form', async ({ page }) => {
  const db = new MockSupabase()
  await db.install(page)
  const uploads = []
  await page.route('**/storage/v1/object/drug-images/**', (route) => {
    if (route.request().method() === 'POST') uploads.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"Key":"drug-images/a.webp","path":"a.webp"}' })
  })
  await page.goto('/#/inventory')
  await page.getByRole('button', { name: '+ Add Drug' }).click()
  const name = page.getByPlaceholder('e.g. Amoxicillin 500mg')
  await name.fill('Amaryl 4 mg')
  const drop = (target, type) => target.evaluate(async (el, mime) => {
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 300
    canvas.getContext('2d').fillRect(0, 0, 600, 300)
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'))
    const data = new DataTransfer(); data.items.add(new File([blob], 'pack', { type: mime }))
    for (const kind of ['dragover', 'drop']) {
      const event = new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer: data })
      el.dispatchEvent(event)
      if (!event.defaultPrevented) throw new Error('the browser would open the file and lose the form')
    }
  }, type)

  await drop(name, 'application/pdf')
  await expect(page.getByText('That is not a picture')).toBeVisible()
  expect(uploads).toHaveLength(0)
  await drop(page.getByTestId('photo-drop'), 'image/png')
  await expect(page.getByRole('button', { name: 'Remove photo' })).toBeVisible()
  expect(uploads).toHaveLength(1)
  await expect(name).toHaveValue('Amaryl 4 mg')
  await page.getByTestId('photo-drop').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/inventory-photo.png' })
})
