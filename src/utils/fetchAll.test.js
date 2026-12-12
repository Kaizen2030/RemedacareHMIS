import { describe, expect, it } from 'vitest'
import { fetchAll } from './fetchAll'

const fake = (n) => () => ({ range: async (a, b) => ({ data: Array.from({ length: Math.max(0, Math.min(b, n - 1) - a + 1) }, (_, i) => a + i), error: null }) })

describe('fetchAll', () => {
  it('loads past the 1000-row cap', async () => {
    const { data } = await fetchAll(fake(2500))
    expect(data).toHaveLength(2500)
    expect(data[2499]).toBe(2499)
  })
  it('stops at cap', async () => {
    const { data } = await fetchAll(fake(5000), { cap: 1500 })
    expect(data).toHaveLength(1500)
  })
  it('returns the error', async () => {
    const { error } = await fetchAll(() => ({ range: async () => ({ data: null, error: { message: 'x' } }) }))
    expect(error.message).toBe('x')
  })
})
