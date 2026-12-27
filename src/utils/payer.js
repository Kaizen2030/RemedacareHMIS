// Who pays for a visit, the same answer in every department: the payer chosen at registration, else the patient's
// insurer or SHA number, else cash. Insurance and SHA bills go to the insurer; self-pay bills go to the cashier.
import { isSelfPayMethod } from './payments/invoices'

export function visitPayer(visit, patient) {
  // Only what was chosen for this visit (at registration or a "Pays by" desk). Having an SHA number or an
  // insurer on file does not make every visit SHA: many members still pay cash. No choice yet = Cash.
  void patient
  const raw = String(visit?.admission_payment_method || visit?.payment_method || '').trim()
  if (!raw) return 'Cash'
  return /^sha\b/i.test(raw) ? 'SHA' : raw
}

/** The insurer a bill is charged to, or null when the patient pays (cash, M-Pesa, card) or it goes on credit. */
export function insurerFor(method) {
  const m = String(method || '').trim()
  if (!m || isSelfPayMethod(m) || /^credit$/i.test(m)) return null
  return /^sha\b/i.test(m) ? 'SHA' : m
}

/** "Dr. Samuel Kimani" whether the saved name already has the title or not. */
export const drName = (name) => (name ? `Dr. ${String(name).trim().replace(/^dr\.?\s*/i, '')}` : '')
