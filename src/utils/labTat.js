// Turnaround times worked out in the app from lab_tests, the same figures as the database report lab_tat().
// Used when that report is not installed, so the Turnaround tab never shows an error instead of numbers.
export const DEFAULT_TAT_TARGETS = { STAT: 60, Urgent: 240, Routine: 1440 }

const minsBetween = (a, b) => (a && b ? (new Date(b) - new Date(a)) / 60000 : null)
const median = (xs) => {
  const v = xs.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b)
  if (!v.length) return null
  const m = Math.floor(v.length / 2)
  return Math.round(v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2)
}
const pct = (rows) => {
  const done = rows.filter((r) => r.tat !== null)
  return done.length ? Math.round((100 * done.filter((r) => r.tat <= r.target).length) / done.length) : null
}

/** tests: lab_tests rows; from/to: 'YYYY-MM-DD' (by order date); now: ms. */
export function labTatLocal(tests = [], { from, to, targets = DEFAULT_TAT_TARGETS, now = Date.now() } = {}) {
  const t0 = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity
  const t1 = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity
  const ordered = (l) => l.created_at || l.ordered_at
  const target = (pr) => Number(targets[pr] ?? targets.Routine ?? 1440)
  const rows = tests
    .filter((l) => { const t = new Date(ordered(l)).getTime(); return t >= t0 && t <= t1 })
    .map((l) => {
      const pr = l.priority || 'Routine'
      const done = l.results_ready_at || l.resulted_at
      return { ...l, pr, target: target(pr), tat: minsBetween(ordered(l), done), lab: minsBetween(l.sample_collected_at, done) }
    })
  const by = (key) => rows.reduce((m, r) => { (m[r[key]] = m[r[key]] || []).push(r); return m }, {})
  const byPriority = Object.fromEntries(Object.entries(by('pr')).map(([p, xs]) => [p, {
    ordered: xs.length, resulted: xs.filter((r) => r.tat !== null).length,
    median_min: median(xs.map((r) => r.tat)), median_lab_min: median(xs.map((r) => r.lab)), within_target_pct: pct(xs),
  }]))
  const byTest = Object.entries(by('test_type')).map(([test, xs]) => ({ test, ordered: xs.length, median_min: median(xs.map((r) => r.tat)), within_target_pct: pct(xs) }))
    .sort((a, b) => b.ordered - a.ordered).slice(0, 15)
  const overdue = tests
    .filter((l) => !(l.results_ready_at || l.resulted_at) && !/^(cancel|reject|referred)/i.test(l.status || ''))
    .map((l) => { const pr = l.priority || 'Routine'; return { id: l.id, test: l.test_type, patient: l.patient_name, priority: pr, minutes: Math.round((now - new Date(ordered(l))) / 60000), target: target(pr) } })
    .filter((o) => o.minutes > o.target)
    .sort((a, b) => b.minutes - a.minutes).slice(0, 50)
  return {
    targets,
    ordered: rows.length,
    resulted: rows.filter((r) => r.tat !== null).length,
    by_priority: byPriority,
    by_test: byTest,
    overdue,
    awaiting_review: tests.filter((l) => l.validation_status === 'needs_review').length,
    auto_validated: rows.filter((r) => r.validation_status === 'auto_validated').length,
    delta_flagged: rows.filter((r) => Array.isArray(r.delta_flags) && r.delta_flags.length > 0).length,
  }
}
