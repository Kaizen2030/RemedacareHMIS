// Reads a drug list (CSV or Excel) into pharmacy_inventory fields, and writes the matching export.
// Columns are found by name, so the file from "Export CSV" can be edited in Excel and imported again.

/** CSV text -> rows of cells. Handles quotes, commas and line breaks inside quotes, and ; as the separator. */
export function parseCsv(text) {
  const src = String(text || '').replace(/^\uFEFF/, '')
  const first = src.split(/\r?\n/, 1)[0]
  const sep = first.split(';').length > first.split(',').length ? ';' : ','
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const endRow = () => { row.push(cell); cell = ''; if (row.some((c) => c.trim())) rows.push(row); row = [] }
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      endRow()
    } else cell += ch
  }
  endRow()
  return rows
}

const HEADERS = {
  drug_name: ['drug name', 'brand', 'brand (drug name)', 'drug_name'],
  generic_name: ['generic', 'generic name', 'generic_name'],
  category: ['category'],
  dosage_form: ['form', 'dosage form', 'dosage_form'],
  strength: ['strength'],
  stock_wholes: ['whole packs', 'stock (packs)', 'stock_wholes'],
  stock_pieces: ['loose pieces', 'stock_pieces'],
  pack_size: ['pack size', 'pack_size'],
  price_kes: ['whole-pack price', 'selling price per pack (kes)', 'price_kes'],
  piece_price_kes: ['piece price', 'selling price per piece (kes)', 'piece_price_kes'],
  cost_price_kes: ['whole-pack cost', 'cost per pack (kes)', 'cost_price_kes'],
  reorder_level: ['reorder level', 'reorder_level'],
  supplier: ['supplier', 'manufacturer / distributor'],
  location: ['location'],
  controlled_drug: ['controlled', 'controlled drug', 'controlled_drug'],
  requires_cold_chain: ['cold chain', 'requires_cold_chain'],
  item_code: ['item code', 'item_code'],
}
const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const money = (n) => Number(n.toFixed(2))
const yes = (v) => /^(y|yes|true|1)$/i.test(v)
const norm = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/**
 * "Amaryl" + "4 mg" -> "Amaryl 4 mg". Prescriptions carry the drug name only, so every strength needs its own name;
 * otherwise a 4 mg prescription could be filled with 1 mg.
 */
export function nameWithStrength(name, strength) {
  const n = String(name || '').trim().replace(/\s+/g, ' ')
  const st = String(strength || '').trim().replace(/\s+/g, ' ')
  if (!/\d/.test(st)) return n
  const tight = (t) => t.toLowerCase().replace(/\s+/g, '')
  const at = tight(n).indexOf(tight(st))
  if (at >= 0 && !/[\d.]/.test(tight(n)[at - 1] || '')) return n
  const lead = st.match(/^[\d.]+/)?.[0]
  const brand = lead && new RegExp(`[\\s-]${lead.replace('.', '\\.')}$`).test(n) ? n.slice(0, -lead.length - 1) : n
  return `${brand} ${st}`
}

/** Same name, strength and pack size = same stock item. */
export const inventoryKey = (r) => [norm(nameWithStrength(r.drug_name, r.strength)), norm(r.strength), Math.max(parseInt(r.pack_size, 10) || 1, 1)].join('|')

/** Rows -> { items, skipped }. An item holds only the fields the file filled in, so a blank never wipes saved details. */
export function rowsToItems(rows, label = 'Line') {
  const head = (rows[0] || []).map(norm)
  const col = {}
  for (const [field, names] of Object.entries(HEADERS)) {
    const i = head.findIndex((h) => names.includes(h))
    if (i >= 0) col[field] = i
  }
  if (col.drug_name == null) throw new Error('The file needs a "Drug Name" column.')
  if (col.price_kes == null) throw new Error('The file needs a "Whole-Pack Price" column.')
  const items = []
  const skipped = []
  rows.slice(1).forEach((r, idx) => {
    const get = (f) => (col[f] == null ? '' : String(r[col[f]] ?? '').trim())
    const drug_name = get('drug_name')
    if (!drug_name) return
    const pack_size = Math.max(Math.round(num(get('pack_size'))) || 1, 1)
    const price_kes = num(get('price_kes'))
    if (price_kes <= 0) { skipped.push(`${label} ${idx + 2}: ${drug_name} has no price`); return }
    const piece = num(get('piece_price_kes')) > 0 ? num(get('piece_price_kes')) : Math.max(money(price_kes / pack_size), 0.01)
    const item = { drug_name: nameWithStrength(drug_name, get('strength')), pack_size, price_kes, piece_price_kes: piece, selling_price: piece }
    for (const f of ['generic_name', 'category', 'dosage_form', 'strength', 'supplier', 'location', 'item_code']) if (get(f)) item[f] = get(f)
    for (const f of ['controlled_drug', 'requires_cold_chain']) if (get(f)) item[f] = yes(get(f))
    const cost = num(get('cost_price_kes'))
    if (cost > 0) { item.cost_price_kes = cost; item.unit_cost = cost / pack_size }
    const reorder = num(get('reorder_level'))
    if (reorder > 0) { item.reorder_level = reorder; item.minimum_stock_level = reorder }
    if (get('stock_wholes') || get('stock_pieces')) {
      item.pieces = Math.max(num(get('stock_wholes')), 0) * pack_size + Math.max(num(get('stock_pieces')), 0)
    }
    items.push(item)
  })
  return { items, skipped }
}

/** Total pieces -> the three stock columns the app keeps. */
export function stockFields(pieces, packSize) {
  return { quantity_in_stock: pieces, stock_wholes: Math.floor(pieces / packSize), stock_pieces: Number((pieces % packSize).toFixed(3)) }
}

/** Pack and photo columns that an older database may not have. Stock, price and cost per piece are always saved. */
const OPTIONAL_COLUMNS = ['pack_size', 'stock_wholes', 'stock_pieces', 'price_kes', 'piece_price_kes', 'cost_price_kes', 'image_url', 'image_source']

/** Which optional columns this database lacks. Reads no rows. */
export async function missingInventoryColumns(supabase) {
  const missing = []
  while (missing.length < OPTIONAL_COLUMNS.length) {
    const left = OPTIONAL_COLUMNS.filter((c) => !missing.includes(c))
    const { error } = await supabase.from('pharmacy_inventory').select(left.join(',')).limit(0)
    const gone = error && left.find((c) => new RegExp(`\\b${c}\\b`).test(error.message || ''))
    if (!gone) break
    missing.push(gone)
  }
  return missing
}

export const withoutColumns = (row, missing) => Object.fromEntries(Object.entries(row).filter(([k]) => !missing.includes(k)))

const STOCK = ['quantity_in_stock', 'stock_wholes', 'stock_pieces']

/**
 * Adds new drugs, 200 at a time -> { done, failed: [message] }. One bad line never loses the others.
 * The database logs opening stock against the drug; some versions do so before the drug exists and refuse it (23503).
 * Those drugs are saved with no stock, then given their stock.
 */
export async function insertDrugs(supabase, rows) {
  const table = () => supabase.from('pharmacy_inventory')
  const failed = []
  let done = 0
  let stockAfter = false
  const add = async (list) => {
    if (!stockAfter) {
      const { error } = await table().insert(list)
      if (!error) { done += list.length; return null }
      if (error.code !== '23503') return error
      stockAfter = true
    }
    const withId = list.map((r) => ({ ...r, id: crypto.randomUUID() }))
    const { error } = await table().insert(withId.map((r) => ({ ...r, ...Object.fromEntries(STOCK.filter((k) => k in r).map((k) => [k, 0])) })))
    if (error) return error
    for (let i = 0; i < withId.length; i += 10) {
      await Promise.all(withId.slice(i, i + 10).map(async (r) => {
        if (!(r.quantity_in_stock > 0)) { done += 1; return }
        const res = await table().update(Object.fromEntries(STOCK.filter((k) => k in r).map((k) => [k, r[k]]))).eq('id', r.id).eq('hospital_id', r.hospital_id)
        if (res.error) failed.push(`${r.drug_name} was added with no stock: ${res.error.message}`); else done += 1
      }))
    }
    return null
  }
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200)
    const error = await add(chunk)
    if (!error) continue
    if (chunk.length === 1 || !/^2[23]/.test(error.code || '')) { failed.push(...chunk.map(() => error.message)); continue }
    for (const row of chunk) {
      const one = await add([row])
      if (one) failed.push(`${row.drug_name}: ${one.message}`)
    }
  }
  return { done, failed }
}

/** Without a pack size column, pack sizes of one drug are one item: pieces added up, priced from the smallest pack. */
export function mergePacks(items) {
  const byDrug = new Map()
  for (const item of items) {
    const key = inventoryKey({ ...item, pack_size: 1 })
    const old = byDrug.get(key)
    if (!old) { byDrug.set(key, item); continue }
    const pieces = old.pieces == null && item.pieces == null ? {} : { pieces: (old.pieces || 0) + (item.pieces || 0) }
    byDrug.set(key, { ...(item.pack_size < old.pack_size ? item : old), ...pieces })
  }
  return [...byDrug.values()]
}

/** Splits items into new drugs and updates. stockMode (for drugs already on the shelf): keep | add | replace. */
export function planImport(items, inventory, stockMode = 'keep') {
  // A drug saved before pack sizes were stored matches any pack of the same name and strength, once.
  const existing = new Map(inventory.filter((i) => i.pack_size != null).map((i) => [inventoryKey(i), i]))
  const packless = new Map(inventory.filter((i) => i.pack_size == null).map((i) => [inventoryKey({ ...i, pack_size: 1 }), i]))
  const seen = new Set()
  const inserts = []
  const updates = []
  const repeated = []
  for (const { pieces, ...item } of items) {
    const key = inventoryKey(item)
    if (seen.has(key)) { repeated.push(item.drug_name); continue }
    seen.add(key)
    const anyPack = inventoryKey({ ...item, pack_size: 1 })
    const old = existing.get(key) || packless.get(anyPack)
    if (old && !existing.has(key)) packless.delete(anyPack)
    if (!old) {
      inserts.push({ generic_name: null, category: null, dosage_form: null, strength: null, supplier: null, location: null, item_code: null,
        cost_price_kes: null, unit_cost: 0, reorder_level: 10, minimum_stock_level: 10, controlled_drug: false, requires_cold_chain: false,
        ...item, ...stockFields(pieces || 0, item.pack_size), active: true, is_active: true })
      continue
    }
    const total = stockMode === 'add' ? Number(old.quantity_in_stock || 0) + (pieces || 0) : pieces
    updates.push({ id: old.id, fields: { ...item, ...(stockMode !== 'keep' && pieces != null ? stockFields(total, item.pack_size) : {}) } })
  }
  return { inserts, updates, repeated }
}

const cellText = (v) => {
  if (v == null) return ''
  if (typeof v === 'object') return String(v.result ?? v.text ?? (v.richText ? v.richText.map((t) => t.text).join('') : ''))
  return String(v)
}

/** Reads a .csv or .xlsx File. In Excel, every sheet with a Drug Name and price column is read. */
export async function readInventoryFile(file) {
  if (/\.xls$/i.test(file.name)) throw new Error('Old .xls files are not supported. Save it as .xlsx or CSV.')
  if (!/\.xlsx$/i.test(file.name)) return rowsToItems(parseCsv(await file.text()))
  const ExcelJS = (await import('exceljs')).default
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(await file.arrayBuffer())
  const out = { items: [], skipped: [] }
  let read = 0
  let problem = null
  for (const ws of book.worksheets) {
    const rows = []
    ws.eachRow({ includeEmpty: false }, (row) => { rows.push(Array.from(row.values).slice(1).map(cellText)) })
    if (!rows.length) continue
    try {
      const part = rowsToItems(rows, `${ws.name} line`)
      out.items.push(...part.items); out.skipped.push(...part.skipped); read += 1
    } catch (e) { problem = problem || e }
  }
  if (!read) throw problem || new Error('The file is empty.')
  return out
}

/** Rows -> CSV text that Excel and parseCsv both read back exactly. */
export function toCsv(rows) {
  const cell = (v) => { const t = String(v ?? ''); return /[",;\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`
}
