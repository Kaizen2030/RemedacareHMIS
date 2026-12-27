import { describe, expect, it } from 'vitest'
import { drName, insurerFor, visitPayer } from './payer'

describe('who pays', () => {
  it('takes the payer chosen for the visit; an SHA number or insurer on file alone means cash', () => {
    expect(visitPayer({ admission_payment_method: 'SHA (Social Health Authority)' }, {})).toBe('SHA')
    expect(visitPayer({ admission_payment_method: 'M-Pesa' }, { sha_member_no: 'SHA-1' })).toBe('M-Pesa')
    expect(visitPayer({}, { insurer: 'AAR Insurance' })).toBe('Cash')
    expect(visitPayer({}, { sha_member_no: 'SHA-1' })).toBe('Cash')
    expect(visitPayer(null, null)).toBe('Cash')
  })
  it('names the insurer only for insurance bills', () => {
    expect(insurerFor('SHA')).toBe('SHA')
    expect(insurerFor('Jubilee Insurance')).toBe('Jubilee Insurance')
    expect(insurerFor('M-Pesa')).toBe(null)
    expect(insurerFor('Credit')).toBe(null)
  })
  it('never doubles the doctor title', () => {
    expect(drName('Dr. Samuel Kimani')).toBe('Dr. Samuel Kimani')
    expect(drName('Samuel Kimani')).toBe('Dr. Samuel Kimani')
  })
})
