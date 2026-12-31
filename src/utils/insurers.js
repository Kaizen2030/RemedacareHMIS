// One list of insurers for every screen (registration, Pays by, billing, pharmacy, insurance claims). It is:
//   the Kenyan medical insurers and schemes below
//   + insurers this hospital added (Insurance → Payer setup, hospital_settings.insurance_config.insurers)
//   + any insurer already on a patient or a bill, so nothing a desk typed ever disappears from the pick lists.
// NHIF ended in October 2024 (SHA replaced it); old "NHIF" entries are read as SHA.
import { useEffect, useState } from 'react'
import supabase from '../supabase'

export const KENYA_INSURERS = [
  'AAR Insurance', 'APA Insurance', 'Britam', 'CIC Insurance', 'First Assurance', 'GA Insurance', 'Geminia Insurance',
  'Heritage Insurance', 'ICEA LION', 'Jubilee Health Insurance', 'Kenindia Assurance', 'Kenya Alliance Insurance',
  'Liaison Healthcare', 'Madison Insurance', 'Minet', 'Old Mutual', 'Pacis Insurance', 'Pioneer Insurance',
  'Resolution Insurance', 'Sanlam', 'Takaful Insurance of Africa', 'Trident Insurance', 'Corporate Scheme',
]

const ALIASES = [
  [/^aar\b/i, 'AAR Insurance'], [/^apa\b/i, 'APA Insurance'], [/^britam/i, 'Britam'], [/^cic\b/i, 'CIC Insurance'],
  [/^jubilee/i, 'Jubilee Health Insurance'], [/^(uap|old mutual)/i, 'Old Mutual'], [/^sanlam/i, 'Sanlam'], [/^minet/i, 'Minet'],
  [/^madison/i, 'Madison Insurance'], [/^resolution/i, 'Resolution Insurance'], [/^heritage/i, 'Heritage Insurance'],
  [/^icea/i, 'ICEA LION'], [/^ga\b/i, 'GA Insurance'], [/^pacis/i, 'Pacis Insurance'], [/^pioneer/i, 'Pioneer Insurance'],
  [/^first assurance/i, 'First Assurance'], [/^geminia/i, 'Geminia Insurance'], [/^kenindia/i, 'Kenindia Assurance'],
  [/^kenya alliance/i, 'Kenya Alliance Insurance'], [/^liaison/i, 'Liaison Healthcare'], [/^takaful/i, 'Takaful Insurance of Africa'],
  [/^trident/i, 'Trident Insurance'], [/^(sha|nhif|social health)/i, 'SHA'],
]
const NOT_INSURERS = /^(cash|m-?pesa|card|bank transfer|cheque|airtel money|credit|split|other|insurance|none|self|self[- ]?pay)$/i

/** The one name used for an insurer ("AAR" and "AAR Insurance" are the same); '' for cash and the like. */
export function canonicalInsurer(name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ')
  if (!n || NOT_INSURERS.test(n)) return ''
  for (const [re, to] of ALIASES) if (re.test(n)) return to
  return n
}

/** Sorted insurer names (SHA not included: every list shows it on its own), each once. */
export function mergeInsurers(...lists) {
  const seen = new Map()
  for (const name of lists.flat()) {
    const c = canonicalInsurer(name)
    if (c && c !== 'SHA' && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c)
  }
  return [...seen.values()].sort((a, b) => (a === 'Corporate Scheme') - (b === 'Corporate Scheme') || a.localeCompare(b))
}

const cache = new Map()
/** Everything this hospital bills to. Cached per hospital for the session; `fresh` reloads. */
export async function loadInsurers(hospitalId, { fresh = false } = {}) {
  if (!hospitalId) return mergeInsurers(KENYA_INSURERS)
  if (!fresh && cache.has(hospitalId)) return cache.get(hospitalId)
  const safe = (p) => Promise.resolve(p).then((r) => (r?.error ? [] : r?.data || []), () => [])
  const [settings, invoices, patients] = await Promise.all([
    safe(supabase.from('hospital_settings').select('insurance_config').eq('hospital_id', hospitalId).limit(1)),
    safe(supabase.from('invoices').select('insurer').eq('hospital_id', hospitalId).not('insurer', 'is', null).order('created_at', { ascending: false }).limit(1000)),
    safe(supabase.from('patients').select('insurer').eq('hospital_id', hospitalId).not('insurer', 'is', null).limit(1000)),
  ])
  const config = settings[0]?.insurance_config || {}
  const own = [...(Array.isArray(config.insurers) ? config.insurers : []), ...Object.keys(config.preauthRules || {}), ...Object.keys(config.tariffGuide || {})]
  const list = mergeInsurers(KENYA_INSURERS, own, invoices.map((r) => r.insurer), patients.map((r) => r.insurer))
  cache.set(hospitalId, list)
  return list
}
export const forgetInsurers = (hospitalId) => cache.delete(hospitalId)

/** React: the hospital's insurer list (the Kenyan list straight away, then the hospital's own added). */
export function useInsurers(hospitalId) {
  const [list, setList] = useState(() => (hospitalId && cache.get(hospitalId)) || mergeInsurers(KENYA_INSURERS))
  useEffect(() => {
    let live = true
    loadInsurers(hospitalId).then((l) => { if (live) setList(l) }, () => {})
    const again = () => loadInsurers(hospitalId, { fresh: true }).then((l) => { if (live) setList(l) }, () => {})
    window.addEventListener('remedacare:insurers_changed', again)
    return () => { live = false; window.removeEventListener('remedacare:insurers_changed', again) }
  }, [hospitalId])
  return list
}
