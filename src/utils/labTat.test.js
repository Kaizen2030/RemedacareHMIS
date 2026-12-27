import { describe, expect, it } from 'vitest'
import { labTatLocal } from './labTat'

const at = (h) => new Date(Date.UTC(2026, 11, 20, h)).toISOString()
describe('lab turnaround in the app', () => {
  it('counts, medians, within target and overdue', () => {
    const d = labTatLocal([
      { id: 1, test_type: 'HbA1c', priority: 'Routine', created_at: at(6), sample_collected_at: at(7), results_ready_at: at(9) },
      { id: 2, test_type: 'HbA1c', priority: 'Routine', created_at: at(6), results_ready_at: at(10) },
      { id: 3, test_type: 'FBC', priority: 'STAT', created_at: at(6), results_ready_at: at(8) },
      { id: 4, test_type: 'FBC', priority: 'STAT', created_at: at(6), status: 'Pending', patient_name: 'Mary' },
    ], { from: '2026-12-19', to: '2026-12-21', now: new Date(at(12)).getTime() })
    expect(d.ordered).toBe(4)
    expect(d.resulted).toBe(3)
    expect(d.by_priority.Routine).toMatchObject({ ordered: 2, resulted: 2, median_min: 210, median_lab_min: 120, within_target_pct: 100 })
    expect(d.by_priority.STAT).toMatchObject({ ordered: 2, resulted: 1, within_target_pct: 0 })
    expect(d.by_test[0]).toMatchObject({ test: 'HbA1c', ordered: 2 })
    expect(d.overdue).toEqual([{ id: 4, test: 'FBC', patient: 'Mary', priority: 'STAT', minutes: 360, target: 60 }])
  })
})
