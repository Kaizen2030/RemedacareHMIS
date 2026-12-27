// Who pays for a visit, the same answer in every department: the payer chosen at registration, else the patient's
// insurer or SHA number, else cash. Insurance and SHA bills go to the insurer; self-pay bills go to the cashier.
import { isSelfPayMethod } from './payments/invoices'

export function visitPayer(visit, patient) {
  const raw = String(visit?.admission_payment_method || visit?.payment_method || patient?.insurer || patient?.insurer_name || patient?.insurance || (patient?.sha_member_no ? 'SHA' : '') || '').trim()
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
