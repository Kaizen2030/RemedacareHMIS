import { describe, expect, it, vi } from 'vitest'
vi.mock('../supabase', () => ({ default: {} }))
import { canonicalInsurer, KENYA_INSURERS, mergeInsurers } from './insurers'

describe('one insurer list', () => {
  it('reads the same insurer however it was typed', () => {
    expect(canonicalInsurer('AAR')).toBe('AAR Insurance')
    expect(canonicalInsurer('UAP Old Mutual')).toBe('Old Mutual')
    expect(canonicalInsurer('NHIF')).toBe('SHA')
    expect(canonicalInsurer('Cash')).toBe('')
  })
  it('keeps the hospital\'s own and the ones on bills, each once', () => {
    const list = mergeInsurers(KENYA_INSURERS, ['KPA Staff Scheme'], ['Madison Insurance', 'madison insurance', 'SHA', 'M-Pesa'])
    expect(list).toContain('KPA Staff Scheme')
    expect(list).toContain('Minet')
    expect(list.filter((x) => /madison/i.test(x))).toHaveLength(1)
    expect(list).not.toContain('SHA')
    expect(list[list.length - 1]).toBe('Corporate Scheme')
  })
})
