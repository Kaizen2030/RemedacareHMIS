import { describe, expect, it } from 'vitest'
import { inRange } from './HistoryLog'

describe('history dates', () => {
  it('keeps whole days, local time, either end open', () => {
    expect(inRange('2026-12-20T23:30:00', '2026-12-20', '2026-12-20')).toBe(true)
    expect(inRange('2026-12-21T00:10:00', '2026-12-20', '2026-12-20')).toBe(false)
    expect(inRange('2026-01-01T08:00:00', '', '')).toBe(true)
    expect(inRange('2026-01-01T08:00:00', '2026-02-01', '')).toBe(false)
    expect(inRange(null, '', '')).toBe(false)
  })
})
