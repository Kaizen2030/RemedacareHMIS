// Main pharmacy, satellite pharmacies and department stock. The database does the work and enforces the rules
// (20270104000000_department_stock.sql); these are the words and sums the screens share.

export const MAIN = 'Main pharmacy'
const num = (v) => Number(v || 0)

export function stockError(e) {
  const m = e?.message || String(e || '')
  if (/permission denied for function/i.test(m)) return 'Drug stock cannot be read yet. Run docs/sql/59_fix_drug_stock_access.sql in Supabase once.'
  if (/does not exist|schema cache|Could not find/i.test(m)) return 'Not installed yet. Run docs/sql/56_department_stock.sql in Supabase.'
  if (/row-level|permission denied/i.test(m)) return 'You do not have permission for that.'
  return m
}

/** Batches of one line: what has expired, and the next expiry of what can still be used. */
export function expiryState(batches = [], today = new Date().toISOString().slice(0, 10)) {
  const left = batches.filter((b) => num(b.quantity) > 0)
  const expired = left.filter((b) => b.expiry_date && b.expiry_date < today).reduce((t, b) => t + num(b.quantity), 0)
  const next = left.map((b) => b.expiry_date).filter((d) => d && d >= today).sort()[0] || null
  const days = next ? Math.round((new Date(next) - new Date(today)) / 86400000) : null
  return { expired, next, days, soon: days !== null && days <= 90 }
}

export const MOVE_LABEL = {
  topup: 'Arrived', use: 'Given', dispense: 'Dispensed', return: 'Returned', transfer_out: 'Sent out', recalled: 'Came back', expired: 'Expired', wasted: 'Wasted', count: 'Counted', reverse: 'Undone',
}
export const BILL_LABEL = { billed: ['green', 'On the bill'], no_patient: ['yellow', 'Patient unknown'], no_price: ['red', 'No price set'], not_billed: ['gray', 'Not charged'], undone: ['gray', 'Undone'], pharmacy_bill: ['green', 'Pharmacy bill'] }

/** What is missing from a flow row: short at counts plus lost on the way. */
export const missingOf = (r) => Math.max(0, -num(r.count_difference)) + num(r.lost_on_way)

export function flowTotals(rows = []) {
  const t = { given: 0, unbilled: 0, missing: 0, removed: 0 }
  for (const r of rows) {
    t.given += num(r.given_value)
    t.unbilled += num(r.unbilled_value)
    t.missing += missingOf(r) * num(r.unit_price)
    t.removed += (num(r.expired) + num(r.wasted)) * num(r.unit_price)
  }
  return t
}

const FLOW_COLUMNS = [['location', 'Place'], ['drug_name', 'Medicine'], ['opening', 'Opening'], ['received', 'Received'], ['given', 'Given to patients'], ['dispensed', 'Dispensed'], ['sent_out', 'Sent out'],
  ['expired', 'Expired'], ['wasted', 'Wasted'], ['count_difference', 'Count difference'], ['closing', 'Left'], ['lost_on_way', 'Lost on the way'], ['given_value', 'Given KES'], ['unbilled_value', 'Not billed KES']]
export function flowCsv(rows = []) {
  // A leading = + - @ in text would run as a formula in Excel
  const cell = (v) => { const x = typeof v === 'string' && /^[=+\-@]/.test(v) && Number.isNaN(Number(v)) ? `'${v}` : String(v ?? ''); return /[",\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x }
  return [FLOW_COLUMNS.map(([, l]) => l), ...rows.map((r) => FLOW_COLUMNS.map(([k]) => r[k]))].map((l) => l.map(cell).join(',')).join('\r\n')
}

/**
 * Does this satellite pharmacy serve the patient? With no departments chosen it serves everyone.
 * In a bed: the pharmacy of their ward (or one serving every inpatient). Not in a bed yet (casualty, OPD, waiting for a
 * bed): the pharmacy of the department they are in, so an emergency patient is served by casualty until moved.
 */
export function servesGroup(place, group, labelOf) {
  const list = place?.departments || []
  if (!list.length) return true
  const ward = String(group.ward || '').trim().toLowerCase()
  const inBed = Boolean(ward && group.bedNo)
  return list.some((d) => {
    const name = String(d).trim().toLowerCase()
    if (inBed) return name === 'inpatient' || ward === name
    return name !== 'inpatient' && labelOf(d).toLowerCase() === String(group.requestingDepartment || '').toLowerCase()
  })
}

/** The one pharmacy nearest the patient: their own ward or department before a pharmacy that serves everyone. */
export function nearestPharmacy(places = [], group, labelOf) {
  const own = places.filter((p) => (p.departments || []).length && servesGroup(p, group, labelOf))
  return own.find((p) => !(p.departments || []).some((d) => String(d).toLowerCase() === 'inpatient')) || own[0] || null
}

/** The pharmacy's stock list as seen from a satellite: same items and prices, the satellite's own quantities. */
export function satelliteInventory(inventory = [], stock = []) {
  const at = new Map(stock.map((w) => [String(w.inventory_id), w]))
  return inventory.map((i) => {
    const w = at.get(String(i.id))
    return { ...i, quantity_in_stock: num(w?.quantity), reorder_level: num(w?.par_level) }
  })
}
