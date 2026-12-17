import { describe, expect, it } from 'vitest'
import { saveDroppingMissing } from './saveTolerant'

describe('saveDroppingMissing', () => {
  it('drops columns the database does not have and saves the rest', async () => {
    const have = new Set(['full_name', 'role'])
    const seen = []
    const run = async (row) => {
      seen.push(Object.keys(row))
      const bad = Object.keys(row).find((k) => !have.has(k))
      return bad ? { error: { message: `Could not find the '${bad}' column of 'staff' in the schema cache` } } : { error: null }
    }
    const res = await saveDroppingMissing(run, { full_name: 'A', role: 'Nurse', section: 'ICU', staff_level: 'Intern' })
    expect(res.error).toBeNull()
    expect(res.dropped).toEqual(['section', 'staff_level'])
    expect(seen.at(-1)).toEqual(['full_name', 'role'])
  })
  it('returns other errors unchanged', async () => {
    const res = await saveDroppingMissing(async () => ({ error: { message: 'permission denied' } }), { a: 1 })
    expect(res.error.message).toBe('permission denied')
  })
})
