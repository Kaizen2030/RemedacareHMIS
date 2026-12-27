import { describe, expect, it } from 'vitest'
import { missingColumn, writeSkippingMissingColumns } from './dbCompat'

describe('writes on an older database', () => {
  it('reads the missing column from Supabase and Postgres errors', () => {
    expect(missingColumn({ message: "Could not find the 'payment_method' column of 'prescriptions' in the schema cache" })).toBe('payment_method')
    expect(missingColumn({ message: 'column "route" of relation "prescriptions" does not exist' })).toBe('route')
    expect(missingColumn({ message: 'permission denied' })).toBe(null)
  })
  it('drops each missing column and still saves the rest (pharmacy release)', async () => {
    const has = new Set(['status', 'dispensed_by', 'quantity'])
    const seen = []
    const run = async (body) => {
      seen.push(Object.keys(body))
      const bad = Object.keys(body).find((k) => !has.has(k))
      return bad ? { error: { message: `Could not find the '${bad}' column of 'prescriptions' in the schema cache` } } : { error: null, body }
    }
    const res = await writeSkippingMissingColumns(run, { status: 'Released', payment_method: 'Cash', dispensed_by: 'Daniel', notes: 'x', quantity: 30 })
    expect(res.error).toBe(null)
    expect(res.body).toEqual({ status: 'Released', dispensed_by: 'Daniel', quantity: 30 })
  })
  it('gives up on other errors', async () => {
    const res = await writeSkippingMissingColumns(async () => ({ error: { message: 'permission denied' } }), { a: 1 })
    expect(res.error.message).toBe('permission denied')
  })
})
