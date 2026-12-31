// Visits still in progress stay on the queues whatever day they started: a patient sent to the lab yesterday and back
// today must still reach the doctor. Visits left open longer than OPEN_DAYS are treated as forgotten and drop off.
export const OPEN_DAYS = 60
/** Stages a visit can still be waiting at (not finished, cancelled or on a ward). */
export const OPEN_STAGES = ['Registration', 'Registered', 'Waiting', 'Vitals', 'Doctor', 'OPD', 'Lab', 'Radiology', 'Pharmacy', 'Prescription', 'Admission Requested']
/** What the doctor's queue shows: waiting for the doctor, or at the lab or imaging and coming back. */
export const DOCTOR_STAGES = ['Doctor', 'OPD', 'Lab', 'Radiology']
/** On a ward, or waiting for a bed: the doctor still reviews them (ward rounds, results, new orders). */
export const INPATIENT_STAGES = ['Admission Requested', 'Admitted', 'In Ward', 'Ward']

/** Where an inpatient is: "ICU · bed ICU-01", or the ward they wait for. */
export function wardPlace(visit = {}) {
  if (visit.ward && visit.bed_no) return `${visit.ward} · bed ${visit.bed_no}`
  if (visit.ward) return visit.status === 'Admission Requested' ? `Waiting for a bed in ${visit.ward}` : visit.ward
  return visit.status === 'Admission Requested' ? 'Waiting for a bed' : 'On a ward'
}

export const openSince = (now = new Date()) => new Date(now.getTime() - OPEN_DAYS * 86400000).toISOString()
export const localMidnight = (now = new Date()) => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d }
/** Started before today (local time). */
export const fromEarlierDay = (visit, now = new Date()) => Boolean(visit?.created_at) && new Date(visit.created_at) < localMidnight(now)

/** Doctor queue order: ready for the doctor first, then with the lab; oldest first inside each. */
export function sortDoctorQueue(visits = []) {
  const rank = (v) => (v.status === 'Lab' || v.status === 'Radiology' ? 1 : 0)
  return [...visits].sort((a, b) => rank(a) - rank(b) || new Date(a.created_at || 0) - new Date(b.created_at || 0))
}

/** Adds open visits from earlier days to a dated list, without repeats. */
export function withOpenVisits(dated = [], open = []) {
  const seen = new Set(dated.map((v) => v.id))
  return [...dated, ...open.filter((v) => !seen.has(v.id))]
}

export const startedLabel = (visit, now = new Date()) => {
  if (!fromEarlierDay(visit, now)) return ''
  const days = Math.round((localMidnight(now) - localMidnight(new Date(visit.created_at))) / 86400000)
  return days === 1 ? 'Since yesterday' : `Since ${new Date(visit.created_at).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}`
}

// ------------------------------------------------------------------ who the doctor is and which patients are theirs
const plainName = (n) => String(n || '').toLowerCase().replace(/^\s*(dr|doctor|prof)\.?\s+/, '').replace(/\s+/g, ' ').trim()
const plainDept = (d) => String(d || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** General consultation: these doctors see walk-ins with no department yet. */
export const isGeneralDepartment = (d) => !plainDept(d) || /\b(outpatient|opd|out patient|general (medicine|practice|consultation|opd)|consultation|walk in|gopd)\b/.test(plainDept(d))
/** A doctor, clinical officer or other prescriber (from the staff role and job title). */
export const isDoctorStaff = (s) => /doctor|physician|medical officer|clinical officer|consultant|specialist|registrar|surgeon|practitioner|paediatrician|pediatrician|obstetric|gyna?ecolog|anaesthet|anesthet|radiologist|intern\b/i.test(`${s?.role || ''} ${s?.job_title || ''}`)
/** "Dr. Grace Wanjiru" from a staff record (clinical officers keep their name only). */
export function doctorLabel(s) {
  const name = String(s?.full_name || '').trim()
  if (!name) return ''
  if (/^dr\.?\s/i.test(name) || /clinical officer/i.test(`${s?.role || ''} ${s?.job_title || ''}`)) return name
  return `Dr. ${name}`
}
/** Same doctor, written with or without "Dr." */
export const sameDoctor = (a, b) => Boolean(plainName(a)) && plainName(a) === plainName(b)
/** Same department, ignoring case and punctuation ("Emergency" = "emergency "). */
export const sameDepartment = (a, b) => Boolean(plainDept(a)) && plainDept(a) === plainDept(b)
/**
 * Is this visit for me? Assigned to me by name, sent to my department, or (for general consultation doctors)
 * a walk-in with no department yet.
 */
export function isForMe(visit = {}, me = null) {
  if (!me?.full_name && !me?.department) return false
  if (visit.assigned_doctor_name && sameDoctor(visit.assigned_doctor_name, me.full_name)) return true
  if (me.department && sameDepartment(visit.speciality, me.department)) return true
  return isGeneralDepartment(me.department) && isGeneralDepartment(visit.speciality)
}
