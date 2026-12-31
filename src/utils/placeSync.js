// Keeps pharmacies in step with wards and departments: a new ward gets its own pharmacy with the ward drug list; a new
// department is served by the right pharmacy (ENT -> Outpatient, CCC -> its own CCC pharmacy, Theatre -> its own
// stock). Deleting one closes its place when nothing is left on the shelf. Same rules as "Set up this hospital".
// Every step is quiet when department stock is not installed or the user may not change it.
import supabase from '../supabase'
import { fetchAll } from './fetchAll'
import { setupPlan } from '../data/pharmacyLists'
import { addStandardList } from '../screens/stock/PlaceDrugList'

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

/** The place a new ward or department needs, from the setup rules. null = nothing (finance, records...). */
export function placeFor({ ward = '', department = '' } = {}) {
  const name = String(ward || department).trim()
  if (!name) return null
  const plan = ward ? setupPlan([name], []) : setupPlan([], [name])
  return plan.find((p) => same(p.name, name)) || plan.find((p) => (p.departments || []).some((d) => same(d, name)) && !['Outpatient', 'General Medicine'].some((d) => same(d, name))) || null
}

/** Make or join the place for a new ward / department, with its drug list. Returns a short note, or ''. */
export async function connectPlace(hospitalId, { ward = '', department = '' } = {}) {
  try {
    const want = placeFor({ ward, department })
    if (!hospitalId || !want) return ''
    const { data: had, error } = await supabase.from('stock_locations').select('id, name, kind, departments, active').eq('hospital_id', hospitalId).ilike('name', want.name).limit(1)
    if (error) return ''
    const place = (had || [])[0]
    if (place) {
      const departments = [...new Set([...(place.departments || []), ...want.departments])]
      await supabase.from('stock_locations').update({ departments, active: true }).eq('id', place.id)
    } else {
      const { error: e } = await supabase.from('stock_locations').insert({ hospital_id: hospitalId, ...want })
      if (e) return ''
    }
    const name = place?.name || want.name
    if (!place) {
      const meds = (await fetchAll(() => supabase.from('pharmacy_inventory').select('*').eq('hospital_id', hospitalId).order('drug_name').order('id'))).data || []
      await addStandardList(hospitalId, name, meds)
    }
    return place ? `${ward || department} is now served by ${name}.` : `${name} added with its drug list. Fill it from Main pharmacy in Drug stock.`
  } catch { return '' }
}

/** Close the ward's / department's own place when its shelf is empty. Returns a note when stock is still there. */
export async function closePlace(hospitalId, name) {
  try {
    const { data: place } = await supabase.from('stock_locations').select('id, name').eq('hospital_id', hospitalId).ilike('name', String(name || '').trim()).maybeSingle()
    if (!place) return ''
    const { data: rows } = await supabase.from('ward_stock').select('quantity').eq('hospital_id', hospitalId).eq('ward', place.name).gt('quantity', 0)
    if ((rows || []).length) return `${place.name} still holds ${rows.length} drugs: return them to Main pharmacy in Drug stock, then close it under Pharmacies & places.`
    await supabase.from('stock_locations').update({ active: false }).eq('id', place.id)
    return ''
  } catch { return '' }
}
