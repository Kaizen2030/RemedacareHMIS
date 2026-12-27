import { describe, expect, it } from 'vitest'
import { fromEarlierDay, sortDoctorQueue, startedLabel, withOpenVisits, openSince, OPEN_DAYS } from './openVisits'

const now = new Date(2026, 11, 27, 10, 0)
const at = (d, h = 9) => new Date(2026, 11, d, h, 0).toISOString()

describe('open visits', () => {
  it('knows visits from earlier days', () => {
    expect(fromEarlierDay({ created_at: at(27, 1) }, now)).toBe(false)
    expect(fromEarlierDay({ created_at: at(26, 23) }, now)).toBe(true)
  })
  it('labels how long a visit has been open', () => {
    expect(startedLabel({ created_at: at(27) }, now)).toBe('')
    expect(startedLabel({ created_at: at(26) }, now)).toBe('Since yesterday')
    expect(startedLabel({ created_at: at(20) }, now)).toMatch(/^Since 20 Dec/)
  })
  it('puts patients ready for the doctor before those still at the lab', () => {
    const q = sortDoctorQueue([{ id: 'a', status: 'Lab', created_at: at(20) }, { id: 'b', status: 'Doctor', created_at: at(27) }, { id: 'c', status: 'Doctor', created_at: at(25) }])
    expect(q.map((v) => v.id)).toEqual(['c', 'b', 'a'])
  })
  it('adds open visits without repeats', () => {
    expect(withOpenVisits([{ id: 1 }], [{ id: 1 }, { id: 2 }]).map((v) => v.id)).toEqual([1, 2])
  })
  it('looks back a fixed number of days', () => {
    expect(new Date(openSince(now)).getTime()).toBe(now.getTime() - OPEN_DAYS * 86400000)
  })
})
