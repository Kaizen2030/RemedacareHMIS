// Who is waiting for a bed: ward bed requests, plus visits a doctor admitted that have no request and no bed yet.
/** Bed requests plus every visit the doctor admitted that has no request and no bed yet, at the ward the doctor chose. */
export function withWaitingVisits(requests = [], visits = [], wards = [], admissions = []) {
 const has = new Set([...requests.map((r) => r.visit_id), ...admissions.filter((a) => a.status === 'Active').map((a) => a.visit_id)].filter(Boolean).map(String))
 const wardId = (name) => wards.find((w) => String(w.name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase())?.id || null
 const waiting = visits.filter((v) => v.status === 'Admission Requested' && !has.has(String(v.id))).map((v) => ({
  id: `visit:${v.id}`, patient_id: v.patient_id, visit_id: v.id, patients: v.patients || null, visits: v, patient_name: v.patients?.full_name || v.patient_name || '',
  admission_type: /emerg|casualt/i.test(`${v.visit_type || ''} ${v.speciality || ''}`) ? 'Emergency' : 'Elective', priority: /emerg|casualt/i.test(`${v.visit_type || ''} ${v.speciality || ''}`) ? 'Urgent' : 'Routine',
  admitting_department: v.speciality || '', referring_doctor: v.assigned_doctor_name || '', requested_ward: v.ward || '', requested_ward_id: wardId(v.ward), status: 'Pending', created_at: v.updated_at || v.created_at,
 }))
 return [...waiting, ...requests]
}
