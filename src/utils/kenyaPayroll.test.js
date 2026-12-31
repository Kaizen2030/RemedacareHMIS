import { describe, expect, it } from 'vitest'
import { kenyaPayslip, payeBeforeRelief } from './kenyaPayroll'

describe('Kenya payslip', () => {
  it('works out KES 50,000 gross', () => {
    const p = kenyaPayslip(50000)
    expect(p).toMatchObject({ nssf: 3000, shif: 1375, housing: 750, taxable: 44875, paye: 5845.85, net: 39029.15 })
    expect(p.employer).toMatchObject({ nssf: 3000, housing: 750 })
  })
  it('caps NSSF at the upper limit and keeps the SHIF minimum', () => {
    expect(kenyaPayslip(200000).nssf).toBe(4320)
    expect(kenyaPayslip(8000).shif).toBe(300)
  })
  it('no PAYE below the threshold, loans after tax', () => {
    expect(kenyaPayslip(20000).paye).toBe(0)
    const p = kenyaPayslip(50000, { other: 5000 })
    expect(p.paye).toBe(5845.85)
    expect(p.net).toBe(34029.15)
  })
  it('uses the hospital rates when the law changes', () => {
    expect(kenyaPayslip(50000, { rates: { shif_rate: 0.03 } }).shif).toBe(1500)
    expect(payeBeforeRelief(30000)).toBe(3900)
  })
})
