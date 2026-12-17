// Readable role groups for staff lists and duty summaries (large departments group and count by role).
export const ROLE_GROUPS = ['Doctors', 'Clinical officers', 'Nurses & midwives', 'Pharmacy', 'Laboratory & imaging', 'Allied health', 'Support & admin', 'Other']

import { jobTitleInfo } from '../data/hospitalWorkforce'

const CADRE_GROUP = (cadre, title) => /^Doctors – grades/.test(cadre) && /clinical officer/i.test(title) ? 'Clinical officers' : /^Doctors|^Dental/.test(cadre) ? 'Doctors'
  : /^Nursing|Blood/.test(cadre) && /nurse|midwi/i.test(title) ? 'Nurses & midwives' : /^Nursing/.test(cadre) ? 'Nurses & midwives' : cadre === 'Pharmacy' ? 'Pharmacy'
  : /Laboratory|Blood|Imaging/.test(cadre) ? 'Laboratory & imaging' : /Physiology|Therapy|Nutrition|Mental|Public/.test(cadre) ? 'Allied health' : 'Support & admin'

export function staffRoleGroup(s = {}) {
  const job = jobTitleInfo(s.job_title) || jobTitleInfo(s.role)   // a title from the hospital job list decides first
  if (job) return CADRE_GROUP(job.cadre, job.title)
  const t = `${s.role_category || ''} ${s.job_title || ''} ${s.role || ''}`.toLowerCase()
  if (/clinical officer|\bco\b/.test(t)) return 'Clinical officers'
  if (/doctor|physician|surgeon|consultant|registrar|medical officer|intern|paediatrician|pediatrician|obstetric|gynaec|anaesth|psychiatrist|radiologist|dentist|specialist/.test(t)) return 'Doctors'
  if (/nurs|midwi|matron/.test(t)) return 'Nurses & midwives'
  if (/pharm/.test(t)) return 'Pharmacy'
  if (/lab|radiograph|sonograph|imaging|microbiolog|technolog/.test(t)) return 'Laboratory & imaging'
  if (/physio|occupational|nutrition|dietit|counsel|psycholog|optom|social worker|speech/.test(t)) return 'Allied health'
  if (/clerk|admin|reception|cashier|account|record|driver|cleaner|housekeep|security|cook|porter|attendant|hr|it\b|ict|support|maintenance/.test(t)) return 'Support & admin'
  return 'Other'
}

/** "3 Doctors · 10 Nurses & midwives · 1 Other" for a list of people (staff objects). */
export function roleSummary(people) {
  const counts = {}
  for (const p of people) { const g = staffRoleGroup(p); counts[g] = (counts[g] || 0) + 1 }
  return ROLE_GROUPS.filter((g) => counts[g]).map((g) => `${counts[g]} ${g}`).join(' · ')
}
