// The lab list by patient: groups a day's tests into one entry per patient, and turns a saved result into rows of
// measurement, value, normal range and flag.
import { evaluateStructuredValue, matchStructuredTemplate } from './labStructuredResults'

const OPEN = ['Pending', 'In Progress']
const RANK = { STAT: 0, Urgent: 1 }
export const isOpenTest = (t) => OPEN.includes(t.status || 'Pending')
export const patientKey = (t) => (t.patient_id ? String(t.patient_id) : `walk-in:${String(t.patient_name || 'Unknown').trim().toLowerCase()}:${t.phone || ''}`)

/** One entry per patient. Urgent open work first, then the longest wait; finished patients last. */
export function groupLabPatients(tests = [], patientsById = {}) {
  const map = new Map()
  for (const t of tests) {
    const key = patientKey(t)
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(t)
  }
  return [...map].map(([key, items]) => {
    const open = items.filter(isOpenTest)
    const patient = patientsById[items[0].patient_id] || null
    return {
      key, items, patient, name: items[0].patient_name || patient?.full_name || 'Patient',
      total: items.length, done: items.length - open.length,
      waiting: items.some((t) => (t.status || 'Pending') === 'Pending'),
      processing: items.some((t) => t.status === 'In Progress'),
      critical: items.some((t) => t.status === 'Critical' || t.critical_flags?.length > 0),
      priority: open.reduce((best, t) => ((RANK[t.priority] ?? 2) < (RANK[best] ?? 2) ? t.priority : best), 'Routine'),
      since: Math.min(...(open.length ? open : items).map((t) => new Date(t.ordered_at || 0).getTime() || Date.now())),
    }
  }).sort((a, b) => ((a.done === a.total) - (b.done === b.total)) || ((RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2)) || (a.since - b.since))
}

// Usual adult ranges, shown only when the lab has not typed its own on the result. They never flag a result.
const USUAL = [
  [/24\s*h.*protein/i, 'Below 150 mg/day'],
  [/albumin.*creatinine|uacr/i, 'Below 3 mg/mmol (30 mg/g)'],
  [/protein.*creatinine/i, 'Below 15 mg/mmol'],
  [/tolerance|ogtt/i, '2-hour value below 7.8 mmol/L'],
  [/fasting.*(sugar|glucose)/i, '3.9–5.5 mmol/L'],
  [/random.*(sugar|glucose)/i, '3.9–7.8 mmol/L'],
  [/hba1c/i, 'Below 5.7% (diabetes: 6.5% or more)'],
  [/^ha?emoglobin/i, 'Men 13–17, women 12–15 g/dL'],
  [/platelet/i, '150–400 ×10⁹/L'],
  [/^esr/i, 'Men 0–15, women 0–20 mm/hr'],
  [/prothrombin/i, '11–13.5 seconds'],
  [/aptt/i, '25–35 seconds'],
  [/lipid/i, 'Total cholesterol below 5.2, LDL below 3.4, triglycerides below 1.7 mmol/L'],
  [/uric acid/i, 'Men 200–430, women 140–360 µmol/L'],
  [/tsh|thyroid/i, 'TSH 0.4–4.0 mIU/L'],
  [/^psa/i, 'Below 4 ng/mL'],
  [/ketone/i, 'Below 0.6 mmol/L'],
  [/serum osmolality/i, '275–295 mOsm/kg'],
  [/calcium/i, '2.1–2.6 mmol/L'],
  [/lithium/i, 'On treatment 0.4–1.0 mmol/L'],
  [/carbamazepine/i, 'On treatment 4–12 mg/L'],
  [/cd4/i, '500–1500 cells/µL'],
  [/^crp/i, 'Below 10 mg/L'],
  [/hiv (rapid|elisa)|vdrl|rpr/i, 'Non-reactive'],
  [/malaria|hepatitis|covid|dengue|brucella/i, 'Negative'],
  [/culture/i, 'No growth'],
]
export const usualRange = (testType) => USUAL.find(([re]) => re.test(String(testType || '')))?.[1] || ''

const rangeText = (f) => {
  if (/\d/.test(f.reference || '')) return f.reference.replace(/(\d)-(\d)/g, '$1–$2')
  if (Number.isFinite(f.low) && Number.isFinite(f.high)) return f.low === 0 ? `Up to ${f.high}` : `${f.low}–${f.high}`
  return f.reference || ''
}
const readJson = (x) => { if (typeof x !== 'string') return x || {}; try { return JSON.parse(x) || {} } catch { return {} } }

function flagFrom(test) {
  const note = String(test.interpretation || '').toLowerCase()
  if (/critical/.test(note) || test.status === 'Critical') return 'critical'
  if (/low/.test(note)) return 'low'
  if (/high/.test(note)) return 'high'
  if (/^(normal|negative)/.test(note)) return 'normal'
  return /abnormal|^positive/.test(note) ? 'abnormal' : ''
}

/** Rows for one test: [{ label, value, unit, range, usual, flag }]. flag: '' | low | high | critical | normal | abnormal. */
export function resultRows(test) {
  const template = matchStructuredTemplate(test.test_type, test.category)
  if (template) {
    const json = readJson(test.result_json)
    const lines = String(test.result_text || '').split(/\n|;\s*/)
    const rows = template.fields.map((f) => {
      const line = lines.find((l) => l.trim().toLowerCase().startsWith(`${f.label.toLowerCase()}:`))
      const value = String(json[f.key] ?? '').trim() || (line ? line.slice(line.indexOf(':') + 1).replace(f.unit || '', '').trim() : '')
      const ev = Number.isFinite(f.low) ? evaluateStructuredValue(f, value) : { status: '' }
      return { label: f.label, value, unit: f.unit || '', range: rangeText(f), usual: false, flag: ev.critical ? 'critical' : ev.status === 'empty' ? '' : ev.status }
    })
    if (rows.some((r) => r.value) || isOpenTest(test)) return rows
  }
  const own = String(test.reference_range || '').trim()
  return [{ label: '', value: String(test.result_value || test.result_text || '').trim(), unit: '', range: own || usualRange(test.test_type), usual: !own, flag: flagFrom(test) }]
}

/** Whole-test verdict for summaries: 'abnormal' if any measurement or the lab's note is out of range, 'normal' only
 *  when nothing is (an "Abnormal - High" note must never count as normal), '' when unknown. */
export function labVerdict(test) {
  const note = String(test.interpretation || '').toLowerCase()
  const flags = resultRows(test).filter((r) => r.value).map((r) => r.flag)
  if (test.status === 'Critical' || /\babnormal\b|\bpositive\b|\breactive\b|\bhigh\b|\blow\b|critical/.test(note.replace(/non-?reactive/g, '')) || flags.some((f) => f && f !== 'normal')) return 'abnormal'
  if (/^(normal|negative|non-?reactive)\b|within normal/.test(note) || (flags.length > 0 && flags.every((f) => f === 'normal'))) return 'normal'
  return ''
}
