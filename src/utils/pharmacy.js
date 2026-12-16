export function normalizeDrugText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function compactDrugText(value) {
  return normalizeDrugText(value).replace(/\s+/g, '')
}

function drugTokens(value) {
  return normalizeDrugText(value)
    .split(' ')
    .filter(Boolean)
}

function drugInitialism(value) {
  return drugTokens(value)
    .map(token => token[0])
    .join('')
}

function drugSignature(value) {
  return drugTokens(value)
    .map(token => token[0] + token.slice(1).replace(/[aeiou]/g, ''))
    .join('')
}

function isSubsequence(query, target) {
  if (!query || !target) return false
  let cursor = 0
  for (const char of target) {
    if (char === query[cursor]) cursor += 1
    if (cursor >= query.length) return true
  }
  return false
}

function candidateStrings(value) {
  const normalized = normalizeDrugText(value)
  if (!normalized) return []

  return [
    normalized,
    compactDrugText(value),
    drugInitialism(value),
    drugSignature(value),
  ].filter(Boolean)
}

export function matchesDrugSearch(query, item) {
  const normalizedQuery = normalizeDrugText(query)
  if (!normalizedQuery) return true

  const compactQuery = compactDrugText(query)
  const candidates = [
    ...(typeof item === 'string' ? candidateStrings(item) : []),
    ...(typeof item === 'object' && item
      ? [
          ...candidateStrings(item.drug_name || item.name),
          ...candidateStrings(item.generic_name),
          ...candidateStrings(item.category),
          ...candidateStrings(item.strength),
        ]
      : []),
  ]

  return candidates.some(candidate => {
    if (candidate.includes(normalizedQuery) || candidate.includes(compactQuery)) return true
    return false
  }) || (/^[a-z]{2,4}$/.test(compactQuery) && typeof item === 'object' && item !== null
    && indexDrug(item).short.some(short => short[0] === compactQuery[0] && isSubsequence(compactQuery, short)))
}

const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|iu|units?|u|%)(?![a-z])/gi
const VOLUME = /\d+(?:\.\d+)?\s*(?:ml|l|litres?)(?![a-z])/gi
const SLOW = /\b(mr|sr|xr|cr|er|la|xl|retard)\b/i
const FORM_WORDS = new Set(['tab', 'tabs', 'tablet', 'tablets', 'cap', 'caps', 'capsule', 'capsules', 'inj', 'injection', 'iv', 'im', 'sc', 'oral', 'syrup', 'suspension',
  'infusion', 'drip', 'vial', 'ampoule', 'amp', 'cream', 'ointment', 'gel', 'drops', 'inhaler', 'spray', 'patch', 'solution', 'bolus', 'mr', 'sr', 'xr', 'cr', 'er', 'la', 'xl', 'retard'])

// "5 mg / 12.5 mg" -> Set(5mg, 12.5mg). Grams and micrograms become mg; "10/2.5/5 mg" shares the last unit.
function readStrengths(text) {
  const flat = String(text || '').replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/((?:\d+(?:\.\d+)?\s*\/\s*)+)(\d+(?:\.\d+)?)\s*(mg|mcg|g|%)/gi, (_, list, last, unit) => `${list.split('/').map((n) => n.trim()).filter(Boolean).map((n) => `${n} ${unit}`).join(' / ')} / ${last} ${unit}`)
  const found = new Set()
  for (const [, n, u] of flat.matchAll(STRENGTH)) {
    const unit = u.toLowerCase()
    if (unit === 'g') found.add(`${Number(n) * 1000}mg`)
    else if (unit === 'mcg' || unit === 'µg') found.add(`${Number(n) / 1000}mg`)
    else if (unit === 'mg' || unit === '%') found.add(`${Number(n)}${unit}`)
    else found.add(`${Number(n)}iu`)
  }
  return { found, base: normalizeDrugText(flat.replace(STRENGTH, ' ').replace(VOLUME, ' ')) }
}

// Worked out once per stock row: a hospital can hold well over a thousand drugs and this runs on every keystroke.
const drugIndex = new WeakMap()
function indexDrug(item) {
  let d = drugIndex.get(item)
  if (!d) {
    const name = readStrengths(item.drug_name)
    const strengths = new Set([...name.found, ...readStrengths(item.strength).found])
    const generic = normalizeDrugText(item.generic_name)
    d = {
      full: normalizeDrugText(item.drug_name),
      base: name.base || normalizeDrugText(item.drug_name),
      generic,
      genericBase: readStrengths(item.generic_name).base || generic,
      combo: /[+/]/.test(item.generic_name || ''),
      slow: SLOW.test(`${item.drug_name} ${item.strength || ''}`),
      strengths,
      strengthKey: [...strengths].sort().join('|') || normalizeDrugText(item.strength),
      short: [item.drug_name, item.generic_name].filter(Boolean).flatMap((v) => [drugInitialism(v), drugSignature(v)]),
    }
    drugIndex.set(item, d)
  }
  return d
}

// True when `text` is the drug name plus only numbers and form words ("metformin tablets").
function isNamePlusForm(text, name) {
  if (!name || !` ${text} `.includes(` ${name} `)) return false
  return ` ${text} `.replace(` ${name} `, ' ').split(' ').filter(Boolean).every((w) => /^\d+$/.test(w) || FORM_WORDS.has(w))
}

function scoreDrug(q, d) {
  if (d.full === q.full) return 100
  // A stated strength must be one this item has: never swap 4 mg for 1 mg.
  if (q.strengths.size && d.strengths.size && [...q.strengths].some((x) => !d.strengths.has(x))) return -1
  if (!q.base) return -1
  if (d.base === q.base) return 96
  if (d.genericBase === q.base) return 95
  if (d.base.replace(/ /g, '') === q.compact) return 92
  if (d.genericBase.replace(/ /g, '') === q.compact) return 88
  if (d.base.startsWith(q.base)) return 80
  // "Amoxicillin" is not "Amoxicillin + clavulanate".
  const genericOk = d.generic && (!d.combo || q.combo)
  if (genericOk && d.genericBase.startsWith(q.base)) return 75
  if (` ${d.base}`.includes(` ${q.base}`)) return 60
  if (genericOk && ` ${d.genericBase}`.includes(` ${q.base}`)) return 55
  if (isNamePlusForm(q.base, d.base)) return 45
  if (isNamePlusForm(q.base, d.genericBase)) return 40
  if (/^[a-z]{2,4}$/.test(q.compact) && d.short.some((s) => s[0] === q.compact[0] && isSubsequence(q.compact, s))) return 35
  return -1
}

/**
 * The stock item a written drug name means. { item, unclear }: unclear is true when the name fits several different
 * drugs or strengths, and then item is null - a person must choose, the system never guesses a strength.
 */
export function resolveDrug(name, inventory = []) {
  const none = { item: null, unclear: false }
  if (!name || !Array.isArray(inventory) || inventory.length === 0) return none
  const read = readStrengths(name)
  const q = { full: normalizeDrugText(name), base: read.base, compact: read.base.replace(/ /g, ''), strengths: read.found, combo: /[+/]/.test(String(name).replace(/\d\s*\/\s*\d/g, '')), slow: SLOW.test(name) }
  if (!q.full) return none
  let best = -1
  let top = []
  for (const item of inventory) {
    const score = scoreDrug(q, indexDrug(item))
    if (score < 0 || score < best) continue
    if (score > best) { best = score; top = [] }
    top.push(item)
  }
  if (!top.length) return none
  // Same brand or generic in plain and slow-release forms: plain unless slow-release was written.
  const sameForm = top.filter((i) => indexDrug(i).slow === q.slow)
  if (sameForm.length) top = sameForm
  const kinds = new Set(top.map((i) => { const d = indexDrug(i); return `${d.genericBase || d.base}#${d.strengthKey}` }))
  if (kinds.size > 1) return { item: null, unclear: true }
  return { item: top.find((i) => Number(i.quantity_in_stock || 0) > 0) || top[0], unclear: false }
}

export function findInventoryMatch(name, inventory = []) {
  return resolveDrug(name, inventory).item
}

/** Drugs to offer while typing: every typed word must start a word in the name, generic or strength. One entry per name. */
export function suggestDrugs(query, inventory = [], limit = 50) {
  const words = drugTokens(query)
  const byName = new Map()
  for (const item of inventory) {
    const d = indexDrug(item)
    const text = ` ${d.full} ${d.generic} ${normalizeDrugText(item.strength)}`
    if (!words.every((w) => text.includes(` ${w}`))) continue
    const seen = byName.get(d.full)
    if (seen) seen.stock += Number(item.quantity_in_stock || 0)
    else byName.set(d.full, { item, stock: Number(item.quantity_in_stock || 0), rank: words.length && d.full.startsWith(words[0]) ? 0 : 1 })
  }
  return [...byName.values()].sort((a, b) => a.rank - b.rank).slice(0, limit)
}

export function canonicalizePrescriptionDrug(name, inventory = []) {
  const match = findInventoryMatch(name, inventory)
  return match?.drug_name || String(name || '').trim()
}

export function getDrugAvailability(name, qty, inventory = []) {
  const { item: match, unclear } = resolveDrug(name, inventory)
  const needed = Math.max(1, Number(qty || 1))
  if (unclear) return { label: 'Choose the exact drug and strength', color: '#C2410C', match: null }
  if (!match) {
    return { label: 'No matching inventory found', color: '#B91C1C', match: null }
  }

  const balance = Number(match.quantity_in_stock || 0)
  if (balance <= 0) {
    return { label: 'Out of stock', color: '#B91C1C', match }
  }
  if (balance < needed) {
    return { label: `Low stock - ${balance} available`, color: '#C2410C', match }
  }
  return { label: `In stock - ${balance} available`, color: '#16A34A', match }
}
