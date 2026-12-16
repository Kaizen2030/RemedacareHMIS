// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { mergePacks, missingInventoryColumns, nameWithStrength, parseCsv, planImport, readInventoryFile, rowsToItems, toCsv } from './inventoryImport'

const HEAD = 'Drug Name,Generic,Category,Form,Strength,Whole Packs,Loose Pieces,Pack Size,Whole-Pack Price,Piece Price,Whole-Pack Cost,Reorder Level,Supplier,Location,Controlled,Cold Chain'
const LIST = `${HEAD}
Actrapid,Insulin soluble (human regular),Endocrine,Injection,100 IU/mL,10,0,1,732,732.0,550,1,Novo Nordisk,Fridge 1,No,Yes
Bruhep,Heparin (unfractionated),Cardiovascular,Injection,"25,000 IU",10,0,1,931,931.0,700,1,Brawn,,No,No
Flomet,Metformin,Endocrine,Tablet,500 mg,10,5,100,113,1.13,85,100,Flamingo,,No,No
Morphia,Morphine,Opioid Analgesic,Injection,10 mg,10,0,10,"1,297",129.7,975,10,Tasa,,Yes,No
Nothing,,,Tablet,5 mg,10,0,10,,,,,,,,`
const items = rowsToItems(parseCsv(LIST))

describe('inventory import', () => {
  it('reads drugs, commas in quotes, flags and stock; skips lines with no price', () => {
    expect(items.items).toHaveLength(4)
    expect(items.skipped).toEqual(['Line 6: Nothing has no price'])
    expect(items.items[0].requires_cold_chain).toBe(true)
    expect(items.items[1].strength).toBe('25,000 IU')
    expect(items.items[2].pieces).toBe(1005)
    expect(items.items[3]).toMatchObject({ controlled_drug: true, price_kes: 1297 })
  })

  it('importing the same file twice does not double the stock', () => {
    const { inserts } = planImport(items.items, [])
    const shelf = inserts.map((r, i) => ({ ...r, id: i }))
    const again = planImport(items.items, shelf)
    expect(again.inserts).toHaveLength(0)
    expect(again.updates[2].fields.quantity_in_stock).toBeUndefined()
    expect(planImport(items.items, shelf, 'add').updates[2].fields).toMatchObject({ quantity_in_stock: 2010, stock_wholes: 20, stock_pieces: 10 })
    expect(planImport(items.items, shelf, 'replace').updates[2].fields.quantity_in_stock).toBe(1005)
  })

  it('never wipes saved details the file leaves out, such as the controlled flag', () => {
    const file = rowsToItems(parseCsv('Drug Name,Strength,Pack Size,Whole-Pack Price\nMorphia,10 mg,10,1400'))
    const { updates } = planImport(file.items, [{ id: 'm', drug_name: 'Morphia', strength: '10 mg', pack_size: 10, controlled_drug: true }])
    expect(updates[0].fields).toMatchObject({ price_kes: 1400 })
    expect(updates[0].fields).not.toHaveProperty('controlled_drug')
    expect(updates[0].fields).not.toHaveProperty('supplier')
  })

  it('puts the strength in the name once, so strengths never share a name', () => {
    expect(nameWithStrength('Amaryl', '4 mg')).toBe('Amaryl 4 mg')
    expect(nameWithStrength('Amaryl 4 mg', '4 mg')).toBe('Amaryl 4 mg')
    expect(nameWithStrength('Metformin 500mg', '500 mg')).toBe('Metformin 500mg')
    expect(nameWithStrength('Foo 25 mg', '5 mg')).toBe('Foo 25 mg 5 mg')
    expect(nameWithStrength('Ecosprin-75', '75 mg')).toBe('Ecosprin 75 mg')
    expect(nameWithStrength('Cobalin-H', 'Not printed')).toBe('Cobalin-H')
  })

  it('works on a database without pack columns', async () => {
    const gone = ['pack_size', 'price_kes', 'piece_price_kes']
    const db = { from: () => ({ select: (c) => ({ limit: async () => { const x = c.split(',').find((k) => gone.includes(k)); return { error: x ? { message: `column pharmacy_inventory.${x} does not exist` } : null } } }) }) }
    expect((await missingInventoryColumns(db)).sort()).toEqual([...gone].sort())
    const pack = (pack_size, pieces, selling_price) => ({ drug_name: 'Nogluc 5 mg', strength: '5 mg', pack_size, pieces, selling_price })
    const merged = mergePacks([pack(112, 1120, 4), pack(28, 280, 5)])
    expect(merged).toMatchObject([{ pack_size: 28, pieces: 1400, selling_price: 5 }])
    const saved = [{ id: 'n', drug_name: 'Nogluc 5 mg', strength: '5 mg', quantity_in_stock: 1400 }]
    expect(planImport(merged, saved)).toMatchObject({ inserts: [], updates: [{ id: 'n' }] })
  })

  it('reports a drug listed twice, and needs the name and price columns', () => {
    expect(planImport([...items.items, items.items[0]], []).repeated).toEqual(['Actrapid 100 IU/mL'])
    expect(() => rowsToItems([['Name', 'Price']])).toThrow(/Drug Name/)
  })

  it('exported CSV reads back exactly', () => {
    const rows = [['Drug Name', 'Strength'], ['Say "hi", Ltd', '5,000 IU']]
    expect(parseCsv(toCsv(rows))).toEqual(rows)
    expect(parseCsv('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
  })

  it('reads every drug sheet in an Excel file', async () => {
    const ExcelJS = (await import('exceljs')).default
    const book = new ExcelJS.Workbook()
    book.addWorksheet('About').addRow(['Notes'])
    for (const [n, d] of [['Diabetes', 'Flomet'], ['Heart', 'Amax']]) {
      const ws = book.addWorksheet(n)
      ws.addRow(['Drug Name', 'Generic', 'Pack Size', 'Whole-Pack Price'])
      ws.addRow([d, null, 100, 113])
    }
    const buf = await book.xlsx.writeBuffer()
    const out = await readInventoryFile({ name: 'drugs.xlsx', arrayBuffer: async () => buf })
    expect(out.items.map((i) => [i.drug_name, i.price_kes, i.piece_price_kes])).toEqual([['Flomet', 113, 1.13], ['Amax', 113, 1.13]])
  }, 120000)
})
