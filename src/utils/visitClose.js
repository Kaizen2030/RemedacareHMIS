// When a visit is finished, and how inpatient bills work.
//
// Outpatient: after the pharmacy releases the drugs the visit closes by itself (Completed) once nothing is left:
// no drug waiting, no lab test still running, no cash bill unpaid. If money is still owed it waits at "Pharmacy"
// and closes when the cashier takes the last payment.
//
// Inpatient (Kenyan practice): nothing on the ward is pay-first. Drugs, labs and bed-days go onto one running bill
// for the admission; the cashier sees it only at the final bill, done at discharge. SHA / insurer bills are claimed,
// never asked from the patient.
import { isSelfPayMethod } from './payments/invoices'
import { writeSkippingMissingColumns } from './dbCompat'

export const INPATIENT_STATUSES = ['Admission Requested', 'Admitted', 'In Ward', 'Ward']
export const RUNNING_TAG = '[Inpatient running bill]'
export const FINAL_TAG = '[Inpatient final bill]'
// a test still being worked on (any other status - completed, critical result, cancelled - no longer holds the visit)
const OPEN_LAB = ['', 'pending', 'ordered', 'in progress', 'collected', 'sample collected', 'processing', 'sent', 'referred out']
const OPEN_RX = ['Pending', 'Approved']

export function isInpatientVisit(visit) {
  if (!visit) return false
  if (INPATIENT_STATUSES.includes(visit.status)) return true
  return /\b(ipd|inpatient|admission|admitted)\b/i.test(String(visit.visit_type || ''))
}

export const runningBillSummary = (summary) => `${RUNNING_TAG} ${summary || ''}`.trim()
export const isRunningBill = (inv) => String(inv?.notes || '').includes(RUNNING_TAG)
export const isFinalBill = (inv) => String(inv?.notes || '').includes(FINAL_TAG)

/** Cash the patient still owes on these bills (SHA / insurer / credit bills are not the patient's to pay now). */
export function patientOwes(invoices = []) {
  return invoices
    .filter((inv) => inv.status !== 'Cancelled' && !inv.insurer && isSelfPayMethod(inv.payment_method))
    .reduce((sum, inv) => sum + Math.max(0, Number(inv.balance_kes || 0)), 0)
}

/** What still keeps a visit open. Pure: pass the visit's prescriptions, lab tests and bills. */
export function openWork({ prescriptions = [], labTests = [], invoices = [] } = {}) {
  const drugs = prescriptions.filter((rx) => OPEN_RX.includes(rx.status || 'Pending'))
  const labs = labTests.filter((t) => OPEN_LAB.includes(String(t.status || '').trim().toLowerCase()))
  const owes = patientOwes(invoices)
  const reasons = []
  if (drugs.length) reasons.push(`${drugs.length} drug${drugs.length > 1 ? 's' : ''} not released`)
  if (labs.length) reasons.push(`${labs.length} lab test${labs.length > 1 ? 's' : ''} not done`)
  if (owes > 0) reasons.push(`KES ${owes.toLocaleString('en-KE')} not paid`)
  return { done: reasons.length === 0, reasons, owes }
}

async function loadVisitWork(supabase, hospitalId, visitId) {
  const [visit, rx, labs, invs] = await Promise.all([
    supabase.from('visits').select('*').eq('id', visitId).eq('hospital_id', hospitalId).maybeSingle(),
    supabase.from('prescriptions').select('id, status, visit_id').eq('hospital_id', hospitalId).eq('visit_id', visitId),
    supabase.from('lab_tests').select('id, status, visit_id').eq('hospital_id', hospitalId).eq('visit_id', visitId),
    supabase.from('invoices').select('id, status, balance_kes, insurer, payment_method, visit_id, notes').eq('hospital_id', hospitalId).eq('visit_id', visitId),
  ])
  const only = (rows) => (rows || []).filter((r) => !r.visit_id || String(r.visit_id) === String(visitId))
  return {
    visit: visit.data || null,
    work: openWork({ prescriptions: only(rx.data), labTests: only(labs.data), invoices: only(invs.data) }),
  }
}

/**
 * Close an outpatient visit when nothing is left. `when` limits which visit stages may be closed
 * (e.g. only visits already at the pharmacy), so paying a consultation fee never closes a visit early.
 * Returns { closed, reasons }.
 */
export async function closeVisitIfDone(supabase, hospitalId, visitId, { when = null } = {}) {
  if (!visitId || !hospitalId) return { closed: false, reasons: [] }
  const { visit, work } = await loadVisitWork(supabase, hospitalId, visitId)
  if (!visit || isInpatientVisit(visit) || ['Completed', 'Discharged', 'Closed', 'Cancelled'].includes(visit.status)) return { closed: false, reasons: work.reasons }
  if (when && !when.includes(visit.status)) return { closed: false, reasons: work.reasons }
  if (!work.done) {
    if (visit.status !== 'Pharmacy' && (!when || when.includes('Prescription'))) {
      await supabase.from('visits').update({ status: 'Pharmacy' }).eq('id', visitId).eq('hospital_id', hospitalId)
    }
    return { closed: false, reasons: work.reasons }
  }
  const { error } = await writeSkippingMissingColumns(
    (body) => supabase.from('visits').update(body).eq('id', visitId).eq('hospital_id', hospitalId),
    { status: 'Completed', completed_at: new Date().toISOString() },
  )
  return { closed: !error, reasons: [] }
}

/** Final bill at discharge: every running-bill item of the admission goes to the cashier (or to the insurer claim). */
export async function finalizeRunningBill(supabase, hospitalId, visitId) {
  if (!visitId) return 0
  const { data } = await supabase.from('invoices').select('id, notes, visit_id').eq('hospital_id', hospitalId).eq('visit_id', visitId)
  const rows = (data || []).filter((inv) => String(inv.visit_id) === String(visitId) && isRunningBill(inv))
  for (const inv of rows) {
    await supabase.from('invoices').update({ notes: String(inv.notes).split(RUNNING_TAG).join(FINAL_TAG) }).eq('id', inv.id).eq('hospital_id', hospitalId)
  }
  return rows.length
}
