// A drug the pharmacist changed. The line keeps who changed it, from what, to what and why, in its instructions
// (older databases have no notes column on prescriptions), so the doctor, ward and pharmacy all read the same reason.

export const SUBSTITUTE_REASONS = [
  { label: 'Out of stock' },
  { label: 'Not stocked here' },
  { label: 'Cheaper option' },
  { label: 'Patient request' },
  { label: 'Allergy', clinical: true },
  { label: 'Drug interaction', clinical: true },
  { label: 'Side effects', clinical: true },
  { label: 'Pregnancy or breastfeeding', clinical: true },
  { label: 'Kidney or liver problem', clinical: true },
  { label: 'Wrong dose or form', clinical: true },
  { label: 'Duplicate medicine', clinical: true },
  { label: 'Prescriber changed it', clinical: true },
  { label: 'Other', clinical: true },
]

const plain = (text) => String(text || '').replace(/[()\r\n]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Clinical reasons and "Other" must be explained; so must giving a drug with a danger warning. */
export function needsSubstitutionNote(reason, hasDanger = false) {
  return hasDanger || !!SUBSTITUTE_REASONS.find((r) => r.label === reason)?.clinical
}

export function substitutionLine({ from, to, reason, note, oldDose, by, at = new Date() }) {
  const why = [plain(reason), plain(note)].filter(Boolean).join(': ')
  return `Substituted ${from} → ${to} (${why}) by ${plain(by) || 'Pharmacist'} ${at.toLocaleString('en-KE')}${oldDose ? ` | was ${plain(oldDose)}` : ''}`
}

/** What was first prescribed and why the latest change was made, or null when the line was never changed. */
export function readSubstitution(rx) {
  const lines = [rx?.notes, rx?.instructions].filter(Boolean).join('\n').split('\n')
    .map((line) => line.match(/Substituted (.+?) → (.+) \(([^()]*)\) by (.*)/)).filter(Boolean)
  if (!lines.length) return null
  const last = lines[lines.length - 1]
  return { from: lines[0][1], to: last[2], reason: last[3], by: last[4].split(' | was ')[0].replace(/ \d{1,2}\/\d{1,2}\/\d{4}.*$/, '') }
}
