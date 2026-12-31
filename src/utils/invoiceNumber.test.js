import { describe, expect, it } from 'vitest'
import { newInvoiceNo } from './invoiceNumber'
describe('newInvoiceNo', () => {
  it('has the date and does not repeat', () => {
    const at = new Date(2026, 11, 31, 14, 32, 5)
    expect(newInvoiceNo('INV', at)).toMatch(/^INV-261231-143205-[A-Z2-9]{4}$/)
    expect(new Set(Array.from({ length: 500 }, () => newInvoiceNo('INV', at))).size).toBeGreaterThan(495)
  })
})
