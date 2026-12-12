// Adds row.patients = { full_name, patient_number, ... } without a PostgREST embed, so screens work even when the
// table has no foreign key to patients (an embed then fails with "Could not find a relationship").
import supabase from '../supabase'

export async function attachPatients(rows, fields = 'id, full_name, patient_number') {
  const list = rows || []
  const ids = [...new Set(list.map((r) => r.patient_id).filter(Boolean))]
  if (!ids.length) return list
  const cols = /\bid\b/.test(fields) ? fields : `id, ${fields}`
  const byId = new Map()
  for (let i = 0; i < ids.length; i += 150) {
    // 150 ids per request keeps the URL short.
    const { data } = await supabase.from('patients').select(cols).in('id', ids.slice(i, i + 150))
    for (const p of data || []) byId.set(p.id, p)
  }
  return list.map((r) => ({ ...r, patients: byId.get(r.patient_id) || null }))
}

// True only when a table or function is missing, not for join or permission errors.
export const isNotInstalled = (e) => {
  const code = e?.code || ''
  const m = e?.message || String(e || '')
  return ['42P01', '42883', 'PGRST205', 'PGRST202'].includes(code) || /relation .* does not exist|function .* does not exist|Could not find the (table|function)/i.test(m)
}
