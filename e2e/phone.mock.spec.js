// The phone layout, against a fake Supabase (e2e/support/mockSupabase.js): green top bar and bottom tabs, every
// screen opens without crashing or sticking out past the screen edge, tab rows become one dropdown, and the account
// menu holds Help and the theme switch. Run: npx playwright test -c playwright.mock.config.js
const { test, expect } = require('@playwright/test')
const { MockSupabase, HOSPITAL_ID } = require('./support/mockSupabase')

const ROUTES = ['/dashboard', '/patients', '/appointments', '/consultation', '/care-pathways', '/chronic-disease', '/referrals', '/wards',
  '/blood-bank', '/morgue', '/theatre', '/telemedicine', '/maternity', '/dialysis', '/emergency', '/icu', '/hivtb', '/biomedical',
  '/quality-safety', '/procurement', '/laboratory', '/radiology', '/antibiogram', '/microbiology', '/critical-results', '/references',
  '/prescriptions', '/expiry', '/pharmacy-controls', '/dashboards', '/pharmacy', '/inventory', '/billing', '/credit', '/mpesa',
  '/sha-claims', '/insurance', '/etims', '/hr', '/ai', '/reports', '/settings']

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const pack = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect x="4" y="16" width="52" height="28" rx="3" fill="${color}"/><rect x="4" y="34" width="52" height="5" fill="#fff"/></svg>`)}`

// Two patients: Wanjiru waiting at pharmacy for Amoxicillin (out of stock), Otieno already dispensed.
const ago = m => new Date(Date.now() - m * 60000).toISOString()
function seed(db) {
  const pts = [
    { id: 'p1', hospital_id: HOSPITAL_ID, full_name: 'Wanjiru Kamau', age: 34, gender: 'Female', phone: '0712345678', patient_number: 'P-0042', allergies: 'Penicillin' },
    { id: 'p2', hospital_id: HOSPITAL_ID, full_name: 'Otieno Omondi', age: 52, gender: 'Male', phone: '0722000111', patient_number: 'P-0043' },
  ]
  db.seed('patients', pts)
  db.seed('visits', [
    { id: 'v1', hospital_id: HOSPITAL_ID, patient_id: 'p1', status: 'Pharmacy', visit_number: 'V-0012', visit_type: 'OPD', assigned_doctor_name: 'Mutua', created_at: ago(50), patients: pts[0] },
    { id: 'v2', hospital_id: HOSPITAL_ID, patient_id: 'p2', status: 'Doctor', visit_number: 'V-0013', visit_type: 'OPD', created_at: ago(20), patients: pts[1] },
  ])
  db.seed('consultations', [
    { id: 'c1', hospital_id: HOSPITAL_ID, visit_id: 'v1', patient_id: 'p1', doctor_name: 'Mutua', presenting_complaint: 'Sore throat and fever for 3 days', examination_findings: 'Tonsillar exudate, T 38.4', diagnosis: 'Acute tonsillitis', icd10_code: 'J03.9', treatment_plan: 'Oral antibiotics, paracetamol, review in 5 days', created_at: ago(55) },
    { id: 'c0', hospital_id: HOSPITAL_ID, visit_id: 'v0', patient_id: 'p1', doctor_name: 'Achieng', diagnosis: 'Uncomplicated malaria', created_at: '2026-09-01T09:00:00Z' },
  ])
  db.seed('vitals', [{ id: 'vt1', hospital_id: HOSPITAL_ID, visit_id: 'v1', patient_id: 'p1', weight_kg: 62, height_cm: 165, recorded_at: ago(45) }])
  db.seed('prescriptions', [
    { id: 'rx1', hospital_id: HOSPITAL_ID, patient_id: 'p1', visit_id: 'v1', drug_name: 'Amoxicillin 500mg', generic_name: 'Amoxicillin', dosage: '1 cap', frequency: 'TDS', duration: '5 days', quantity: 15, status: 'Pending', prescribed_by: 'Mutua', created_at: ago(48) },
    { id: 'rx2', hospital_id: HOSPITAL_ID, patient_id: 'p2', visit_id: 'v2', drug_name: 'Paracetamol 500mg', generic_name: 'Paracetamol', quantity: 10, status: 'Released', dispensed_by: 'Amina', created_at: ago(90) },
  ])
  db.seed('pharmacy_inventory', [
    { id: 'i1', hospital_id: HOSPITAL_ID, drug_name: 'Amoxicillin 500mg', generic_name: 'Amoxicillin', category: 'Antibiotic', quantity_in_stock: 0, selling_price: 10, image_url: pack('#B42318') },
    { id: 'i2', hospital_id: HOSPITAL_ID, drug_name: 'Amoxil 500mg', generic_name: 'Amoxicillin', category: 'Antibiotic', quantity_in_stock: 40, selling_price: 14, image_url: pack('#175CD3') },
    { id: 'i3', hospital_id: HOSPITAL_ID, drug_name: 'Azithromycin 500mg', generic_name: 'Azithromycin', category: 'Antibiotic', quantity_in_stock: 12, selling_price: 50 },
    { id: 'i4', hospital_id: HOSPITAL_ID, drug_name: 'Paracetamol 500mg', generic_name: 'Paracetamol', category: 'Analgesic', quantity_in_stock: 200, selling_price: 2 },
  ])
}

async function sticksOut(page) {
  return page.evaluate(() => {
    const width = window.innerWidth
    const bad = []
    if (document.documentElement.scrollWidth > width + 1) bad.push(`page ${document.documentElement.scrollWidth}px wide`)
    for (const el of document.querySelectorAll('.rc-topbar *, .rc-tabbar *')) {
      const box = el.getBoundingClientRect()
      if (box.width && box.right > width + 1) bad.push(`${el.tagName} "${(el.textContent || '').trim().slice(0, 30)}"`)
    }
    return bad.slice(0, 5)
  })
}

test.describe('phone layout', () => {
  test('green top bar with one row, bottom tabs, account menu with Help and a grey cover', async ({ page }) => {
    const db = new MockSupabase()
    await db.install(page)
    await page.goto('/#/dashboard')
    const tabs = page.getByRole('navigation', { name: 'Quick tabs' })
    await expect(tabs).toBeVisible()
    await expect(tabs.getByRole('button', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('.rc-topbar-title')).toHaveText('Dashboard')
    await expect(page.getByRole('button', { name: /^Search/ })).toHaveCount(1) // only the bottom tab
    const topbar = await page.locator('.rc-topbar').boundingBox()
    expect(topbar.height).toBeLessThan(80)

    await page.getByRole('button', { name: /^Account:/ }).click()
    await expect(page.getByTestId('topbar-overlay')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Help and report a problem' })).toBeVisible()
    await page.getByTestId('topbar-overlay').click({ position: { x: 20, y: 600 } })
    await expect(page.getByTestId('topbar-overlay')).toHaveCount(0)

    await tabs.getByRole('button', { name: 'Patients' }).click()
    await expect(page).toHaveURL(/#\/patients/)
    await tabs.getByRole('button', { name: 'Menu' }).click()
    await expect(page.getByRole('complementary', { name: 'Main menu' })).toBeInViewport()
  })

  test('tab rows become one dropdown that switches the section', async ({ page }) => {
    const db = new MockSupabase()
    await db.install(page)
    await page.goto('/#/reports')
    const picker = page.getByRole('combobox', { name: 'Report sections' })
    await expect(picker).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Report sections' })).toBeHidden()
    await picker.selectOption({ label: 'Financial' })
    await expect(page.locator('[role="tab"][aria-selected="true"]')).toHaveText('Financial')

    await page.goto('/#/laboratory')
    const lab = page.getByRole('combobox', { name: 'Laboratory sections' })
    await lab.selectOption({ label: 'Referrals' })
    await expect(page.getByRole('button', { name: '+ New Referral' })).toBeVisible()
    await expect(lab).toHaveValue('3')
  })

  test('consultation: the queue fills the screen; a patient opens on their own with a way back', async ({ page }) => {
    const db = new MockSupabase()
    db.seed('visits', [{ id: 'v1', hospital_id: HOSPITAL_ID, status: 'Doctor', visit_number: 'V-0012', speciality: 'General', created_at: new Date().toISOString(), patient_id: 'p1',
      patients: { id: 'p1', full_name: 'Wanjiru Kamau', gender: 'Female', date_of_birth: '1990-04-02', phone: '0712345678', patient_number: 'P-0042' } }])
    await db.install(page)
    await page.goto('/#/consultation')
    await expect(page.getByText('Select a patient')).toHaveCount(0)
    await page.getByText('Wanjiru Kamau').first().click()
    await expect(page.getByText('Doctor queue', { exact: false }).first()).toBeVisible()
    await expect(page.getByText('1 ready · 0 at lab or imaging')).toHaveCount(0)
    await page.getByRole('button', { name: '← Doctor queue' }).click()
    await expect(page.getByText('1 ready · 0 at lab or imaging')).toBeVisible()
  })

  test('filters fold behind one button; extra actions fold into More; long intros hidden', async ({ page }) => {
    const db = new MockSupabase()
    await db.install(page)
    await page.goto('/#/hr')
    const filters = page.getByRole('button', { name: 'Filters', exact: true })
    await expect(filters).toBeVisible()
    const departments = page.locator('select').filter({ hasText: 'All Departments' })
    await expect(departments).toBeHidden()
    await filters.click()
    await expect(departments).toBeVisible()
    await departments.selectOption({ index: 1 }).catch(() => {})
    await expect(page.getByPlaceholder(/Search name, staff no/)).toBeVisible()

    await page.goto('/#/insurance')
    const more = page.getByRole('combobox', { name: 'More actions' })
    await expect(more).toBeVisible()
    await expect(page.getByRole('button', { name: 'Payer Setup' })).toBeHidden()
    await expect(page.getByRole('button', { name: '+ New Claim' })).toBeVisible()
    await more.selectOption({ label: 'Payer Setup' })
    await expect(page.getByRole('button', { name: 'Save Payer Setup' })).toBeVisible()

    await page.goto('/#/dialysis')
    await expect(page.getByText(/URR and Kt\/V calculated/)).toBeHidden()
    await page.goto('/#/sha-claims')
    await expect(page.getByRole('combobox', { name: /section|claims/i }).first()).toBeVisible()
  })

  test('patients: Queue / Registry switch, stage tiles filter the queue, empty state checks a patient in', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    await db.install(page)
    await page.goto('/#/patients')
    await expect(page.getByRole('button', { name: /Queue\s*2/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('2 visits · 2 registered')).toBeVisible()
    await expect(page.getByText('Patient Stages')).toBeVisible()
    await page.getByRole('button', { name: /^1\s*Pharmacy$/ }).click()
    await expect(page.getByText('Wanjiru Kamau')).toBeVisible()
    await expect(page.getByText('Otieno Omondi')).toHaveCount(0)
    await page.getByRole('button', { name: /^0\s*Lab$/ }).click()
    await expect(page.getByText('No patients at Lab')).toBeVisible()
    await page.getByRole('button', { name: 'Check in patient' }).click()
    await expect(page.getByRole('dialog').or(page.getByPlaceholder(/search/i).last())).toBeVisible()
    const box = await page.getByRole('button', { name: 'Register Patient' }).first().boundingBox()
    expect(box.width).toBeGreaterThan(140)
  })

  test('registry: patients are cards with New Visit, Timeline and More; duplicates fold into one line', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    db.tables.patients.push({ id: 'p3', hospital_id: HOSPITAL_ID, full_name: 'Wanjiru Kamau', age: 34, gender: 'Female', phone: '0712345678', patient_number: 'P-0050', created_at: new Date().toISOString() })
    await db.install(page)
    await page.goto('/#/patients')
    await page.getByRole('button', { name: /Registry/ }).click()
    const list = page.getByLabel('Patient registry')
    await expect(list.getByRole('button', { name: 'Otieno Omondi' })).toBeVisible()
    await expect(list.getByText('P-0043 · 52 yrs · Male')).toBeVisible()
    await expect(list.getByRole('button', { name: 'New Visit' }).first()).toBeVisible()
    await expect(list.getByRole('combobox', { name: 'More for Otieno Omondi' })).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)

    await expect(page.getByText('1 possible duplicate')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Merge', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Review' }).click()
    await expect(page.getByRole('button', { name: 'Merge', exact: true })).toBeVisible()
    await expect(page.getByText(/P-0050/).first()).toBeVisible()
  })

  test('pharmacy: patient list with weight, height and waiting time; a missing drug is substituted', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    db.tables.staff.push({ id: 's2', hospital_id: HOSPITAL_ID, full_name: 'Peter Kiprop', role: 'Pharmacist', department: 'Pharmacy', status: 'Active' })
    await db.install(page)
    await page.goto('/#/pharmacy')
    const list = page.getByLabel('Pharmacy patients')
    await expect(list.getByText('Wanjiru Kamau')).toBeVisible()
    await expect(list.getByText('34y · F · 62 kg · 165 cm')).toBeVisible()
    await expect(list.getByText(/#P-0042 · Dr\. Mutua/)).toBeVisible()
    await expect(list.getByText(/Waiting 4\d min/)).toBeVisible()
    // The packs are in the queue; a tap on the photo in the prescription shows it large.
    await expect(list.getByRole('img', { name: 'Amoxicillin 500mg', exact: true })).toBeVisible()
    await list.getByRole('button', { name: 'View' }).click()
    await page.getByRole('button', { name: 'Enlarge photo of Amoxicillin 500mg' }).click()
    await expect(page.getByRole('dialog', { name: 'Photo of Amoxicillin 500mg' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const summary = page.getByRole('region', { name: 'Clinical summary' })
    await expect(summary).toContainText('J03.9 Acute tonsillitis')
    await expect(summary).toContainText('Sore throat and fever')
    await expect(summary).toContainText('Penicillin')
    await expect(summary.getByRole('region', { name: 'Patient timeline' })).toContainText('Uncomplicated malaria')
    // Penicillin allergy: the amoxicillin line warns, and approving it needs a confirmation.
    await expect(page.getByRole('alert').filter({ hasText: /Amoxicillin 500mg: patient allergy recorded/ })).toBeVisible()
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByText('Approve anyway? Only if the prescriber has confirmed it is safe.', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    expect(db.tables.prescriptions.find(rx => rx.id === 'rx1').status).toBe('Pending')
    await page.getByRole('button', { name: 'Substitute' }).click()
    const dialog = page.getByRole('dialog', { name: 'Substitute drug' })
    await expect(dialog.getByRole('button', { name: /Amoxil 500mg/ })).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Amoxicillin 500mg/ })).toHaveCount(0) // the missing one is not offered
    await dialog.getByRole('button', { name: /Amoxil 500mg/ }).click()
    await expect(dialog.getByRole('alert')).toContainText('Penicillin')
    await expect(dialog.getByLabel('Prescribed and replacement').locator('img')).toHaveCount(2)
    // The allergy warning makes a note compulsory; the dose can be changed with the drug.
    await expect(dialog.getByRole('button', { name: 'Add a note' })).toBeDisabled()
    await dialog.getByLabel('Note (needed)').fill('Dr Mutua confirmed, past rash was not an allergy')
    await dialog.getByLabel('Frequency').fill('BD')
    await dialog.getByLabel('Quantity').fill('10')
    await dialog.getByRole('button', { name: 'Use Amoxil 500mg' }).click()
    await expect(dialog).toHaveCount(0)
    expect(db.tables.prescriptions.find(rx => rx.id === 'rx1')).toMatchObject({ drug_name: 'Amoxil 500mg', status: 'Pending', frequency: 'BD', quantity: 10 })
    expect(db.tables.prescriptions.find(rx => rx.id === 'rx1').instructions).toContain('was 1 cap TDS 5 days qty 15')
    await expect(page.getByText(/Substitute for Amoxicillin 500mg · Out of stock: Dr Mutua confirmed.* · by Peter Kiprop/)).toBeVisible()
    // Ward medicines and the full prescription list open in the same screen.
    // three views (Dispense, Wards, History): on a phone they are a dropdown, not buttons
    const views = page.getByRole('combobox', { name: 'Pharmacy view' })
    if (await views.count()) await views.selectOption({ label: 'Wards & all prescriptions' })
    else await page.getByRole('button', { name: 'Wards & all prescriptions' }).click()
    await expect(page.getByText(/All Prescriptions/).first()).toBeVisible()
  })

  test('library: pathways, guides and references in one place; search finds related items, long lists stay short', async ({ page }) => {
    const db = new MockSupabase()
    await db.install(page)
    await page.goto('/#/references')
    await expect(page.locator('.rc-topbar-title')).toHaveText('Library')
    const sections = page.getByRole('combobox', { name: 'Library sections' })
    await expect(sections.locator('option')).toHaveText(['Care pathways', 'Clinical guides', 'References', 'Hospital documents'])
    await expect(page.getByText(/^12 of \d+ guides$/)).toBeVisible()
    await expect(page.getByRole('button', { name: /^Show \d+ more guides$/ })).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search guides' }).fill('tb')
    await expect(page.getByText(/\d+ guides? found/)).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Guides' }).getByText(/tubercul/i).first()).toBeVisible()
    await page.getByRole('searchbox', { name: 'Search guides' }).fill('zzqx')
    await expect(page.getByText('No guides match. Try another word.')).toBeVisible()

    await sections.selectOption({ label: 'Care pathways' })
    await page.getByRole('searchbox', { name: 'Search pathways' }).fill('sugar')
    await expect(page.getByRole('navigation', { name: 'Care pathways' }).getByText(/diabet/i).first()).toBeVisible()
  })

  test('every screen opens on a phone and nothing sticks out past the edge', async ({ page }) => {
    test.setTimeout(300000)
    const errors = []
    let current = ''
    page.on('pageerror', error => errors.push(`${current}: ${error.message} ${(error.stack || '').split('\n')[1] || ''}`))
    const db = new MockSupabase()
    await db.install(page)
    for (const route of ROUTES) {
      current = route
      await page.goto(`/#${route}`)
      await expect(page.locator('.rc-topbar-title')).not.toHaveText('')
      await page.waitForTimeout(400)
      await expect(page.getByText(/Something went wrong|crashed/i)).toHaveCount(0)
      expect(await sticksOut(page), route).toEqual([])
    }
    expect(errors).toEqual([])
  })
})

test.describe('desktop layout is unchanged', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })
  test('full top bar, no bottom tabs, tabs stay as tabs', async ({ page }) => {
    const db = new MockSupabase()
    await db.install(page)
    await page.goto('/#/reports')
    await expect(page.getByRole('navigation', { name: 'Quick tabs' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Search\s*Ctrl\/Cmd \+ K/ })).toBeVisible()
    await expect(page.getByRole('tablist', { name: 'Report sections' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Report sections' })).toHaveCount(0)
    await page.goto('/#/insurance')
    await expect(page.getByRole('button', { name: 'Payer Setup' })).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'More actions' })).toHaveCount(0)
    await page.goto('/#/hr')
    await expect(page.locator('select').filter({ hasText: 'All Departments' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Filters', exact: true })).toHaveCount(0)
  })

  test('pharmacy patient table has the pharmacist columns', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    await db.install(page)
    await page.goto('/#/pharmacy')
    const table = page.getByRole('table', { name: 'Pharmacy patients' })
    for (const head of ['Patient', 'Department', 'Doctor', 'Prescription', 'Value (KES)', 'Waiting', 'Status', 'Action']) await expect(table.getByRole('columnheader', { name: head, exact: true })).toBeVisible()
    await page.getByRole('button', { name: /^All \(/ }).click()
    await expect(table.getByRole('row', { name: /Otieno Omondi/ })).toContainText('Dispensed')
    await expect(table.getByRole('row', { name: /Wanjiru Kamau/ })).toContainText('62 kg')
  })

  test('pharmacy: an open patient stays open while the queue refreshes', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    await db.install(page)
    await page.goto('/#/pharmacy')
    const table = page.getByRole('table', { name: 'Pharmacy patients' })
    await table.getByRole('row', { name: /Wanjiru Kamau/ }).getByRole('button').first().click()
    const close = page.getByRole('region', { name: 'Pharmacy patient' }).getByRole('button', { name: '← All patients' })
    await expect(close).toBeVisible()
    let loads = 0
    page.on('request', (r) => { if (r.url().includes('/rest/v1/prescriptions') && r.method() === 'GET') loads += 1 })
    // a burst of changes elsewhere in the hospital
    await page.evaluate(() => { for (let i = 0; i < 5; i += 1) window.dispatchEvent(new CustomEvent('remedacare:prescriptions_changed')) })
    await expect.poll(() => loads, { timeout: 5000 }).toBeGreaterThan(0)
    await page.waitForTimeout(800)
    expect(loads).toBe(1)
    await expect(page.getByText('Loading pharmacy queue...')).toHaveCount(0)
    await expect(close).toBeVisible()
  })

  test('pharmacy: a patient opens with the timeline on the left and the prescription with its actions on the right', async ({ page }) => {
    const db = new MockSupabase()
    seed(db)
    await db.install(page)
    await page.goto('/#/pharmacy')
    const table = page.getByRole('table', { name: 'Pharmacy patients' })
    await table.getByRole('row', { name: /Wanjiru Kamau/ }).click()
    const work = page.getByRole('region', { name: 'Pharmacy patient' })
    await expect(table).toHaveCount(0)
    const timeline = work.getByRole('region', { name: 'Clinical summary' })
    const rx = work.getByRole('region', { name: 'Prescription' })
    await expect(timeline).toContainText('J03.9 Acute tonsillitis')
    await expect(rx).toContainText('Amoxicillin 500mg')
    await expect(rx.getByRole('button', { name: 'Substitute' }).first()).toBeVisible()
    await expect(rx.getByRole('group', { name: 'Actions' })).toContainText('1. Approve')
    const [left, right] = await Promise.all([timeline.boundingBox(), rx.boundingBox()])
    expect(left.x).toBeLessThan(right.x)
    if (process.env.SHOT) await page.screenshot({ path: 'test-results/pharm1.png' })
    await work.getByRole('button', { name: '← All patients' }).click()
    await expect(table).toBeVisible()
    // anyone in the register, not only the queue
    db.tables.patients.push({ id: 'p77', hospital_id: HOSPITAL_ID, full_name: 'Grace Achieng Otieno', patient_number: 'P-0077', age: 61, gender: 'Female' })
    await page.getByLabel('Search prescriptions').fill('grace')
    await page.getByRole('region', { name: 'Other patients' }).getByRole('button', { name: /Grace Achieng Otieno/ }).click()
    await expect(page.getByRole('region', { name: 'Pharmacy patient' })).toContainText('No prescription waiting')
  })
})
