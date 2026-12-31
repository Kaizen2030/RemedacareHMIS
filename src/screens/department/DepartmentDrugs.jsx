// "Drugs" tab on a department page: the stock this department keeps, what the pharmacy has sent (confirm it arrived),
// what it asked for, and what was given to patients here. Same rules and data as Drug stock (screens/stock/DepartmentStock.jsx),
// fixed to this department. The pharmacy's own department page sees every place's requests.
import { useCallback, useEffect, useState } from 'react'
import supabase from '../../supabase'
import { resolveRole } from '../../access'
import { fetchAll } from '../../utils/fetchAll'
import { MAIN, stockError } from '../../utils/departmentStock'
import { RequestsTab, StockTab } from '../stock/DepartmentStock'
import PlaceOrders from '../stock/PlaceOrders'
import { C, Chip, s } from '../ncd/ui'

const NAME_KEY = 'remedacare.pharmacyControls.name'
const readName = () => { try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' } }
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

export default function DepartmentDrugs({ hospitalId, department, type, userRole, active, onCount, navigate }) {
  const [places, setPlaces] = useState(undefined)     // undefined loading, null not installed / not allowed
  const [denied, setDenied] = useState('')
  const [meds, setMeds] = useState([])
  const [me, setMe] = useState(null)
  const [isPharm, setIsPharm] = useState(false)
  const [view, setView] = useState('')
  const [team, setTeam] = useState([])
  const [err, setErr] = useState('')
  const [waiting, setWaiting] = useState(0)
  const [tick, setTick] = useState(0)
  const isPharmacyDept = type === 'pharmacy'

  const loadPlaces = useCallback(async () => {
    const { data, error } = await supabase.from('stock_locations').select('*').eq('hospital_id', hospitalId).eq('active', true).order('name')
    if (error) { setDenied(/does not exist|schema cache|relation/i.test(error.message || '') ? '' : stockError(error)); setPlaces(null); return }
    setPlaces(data || [])
  }, [hospitalId])

  // the small count on the tab: deliveries on their way here and requests not yet sent
  useEffect(() => {
    if (!hospitalId || !department) return
    let live = true
    void supabase.from('ward_topup_requests').select('id, ward, status').eq('hospital_id', hospitalId).in('status', ['requested', 'issued']).limit(300)
      .then(({ data }) => {
        if (!live) return
        const n = (data || []).filter((r) => isPharmacyDept ? r.status === 'requested' : r.status === 'issued' && same(r.ward, department)).length
        setWaiting(n); onCount?.(n)
      })
    return () => { live = false }
  }, [hospitalId, department, isPharmacyDept, onCount, tick])

  useEffect(() => {
    if (!active || !hospitalId || places !== undefined) return
    void (async () => {
      const [m, u, p] = await Promise.all([
        fetchAll(() => supabase.from('pharmacy_inventory').select('*').eq('hospital_id', hospitalId).order('drug_name').order('id')),
        supabase.auth.getUser(),
        supabase.rpc('pharm_is_staff', { p_hospital: hospitalId }),
      ])
      setMeds(m.data || []); setMe(u?.data?.user?.id || null); setIsPharm(Boolean(p.data))
      await loadPlaces()
    })()
  }, [active, hospitalId, places, loadPlaces])

  // the pharmacists and pharm techs posted to this place
  useEffect(() => {
    if (!active || !hospitalId || !places) return
    const here = places.find((p) => same(p.name, department)) || places.find((p) => p.kind === 'satellite' && (p.departments || []).some((d) => same(d, department)))
    if (!here) { setTeam([]); return }
    void supabase.from('staff').select('id, full_name, role, job_title, department, status').eq('hospital_id', hospitalId).then(({ data }) => {
      setTeam((data || []).filter((x) => same(x.department, here.name) && /pharm/i.test(`${x.role || ''} ${x.job_title || ''}`)
        && !['Terminated', 'Deceased', 'Rejected', 'Suspended', 'Resigned'].includes(x.status)))
    })
  }, [active, hospitalId, places, department])

  if (!active) return null
  if (places === undefined) return <div style={{ ...s.card, ...s.sub }} role="status">Loading drugs…</div>
  if (places === null) return <div style={{ ...s.card, ...s.sub }}>{denied ? (/permission for that/.test(denied) ? 'Drug stock is for clinical, pharmacy and admin staff.' : denied) : 'Department stock is not installed yet. Run docs/sql/56_department_stock.sql in Supabase.'}</div>

  // its own shelf, or else the pharmacy that serves this department (Emergency Medicine -> Emergency pharmacy)
  const named = places.find((p) => same(p.name, department))
  const servedBy = places.find((p) => p.kind === 'satellite' && !same(p.name, department) && (p.departments || []).some((d) => same(d, department)))
  const own = named || servedBy
  const supplier = named ? servedBy?.name || MAIN : MAIN
  const canAdd = isPharm || resolveRole(userRole) === 'Admin'
  async function startHere() {
    setErr('')
    const { error } = await supabase.from('stock_locations').insert({ hospital_id: hospitalId, name: department, kind: 'department', departments: [] })
    if (error && !/duplicate/i.test(error.message || '')) setErr(stockError(error)); else void loadPlaces()
  }
  const ctx = { hospitalId, meds, me, myName: readName(), isPharm, setErr, places }
  const isPharmacyPlace = own?.kind === 'satellite'
  const tabs = [...(isPharmacyPlace ? [['orders', 'Orders to dispense']] : []), ['stock', 'Stock here'], ['requests', `Deliveries & requests${waiting ? ` (${waiting})` : ''}`]]
  const current = tabs.some(([k]) => k === view) ? view : tabs[0][0]

  if (isPharmacyDept) return (
    <div>
      {err && <div role="alert" style={s.err}>{err}</div>}
      <div style={{ ...s.card, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <span style={{ flex: 1 }}><b>Requests from departments</b> <span style={s.sub}>· {places.length} places get drugs from the pharmacy</span></span>
        <button type="button" style={{ ...s.btn, ...s.ghost }} onClick={() => navigate?.('/pharmacy-controls')}>Open Drug stock</button>
      </div>
      <RequestsTab {...ctx} onChanged={() => setTick((t) => t + 1)} />
    </div>
  )

  if (!own) return (
    <div style={{ ...s.card, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      {err && <div role="alert" style={{ ...s.err, width: '100%' }}>{err}</div>}
      <span style={{ flex: 1 }}><b>No drug stock kept here yet.</b> <span style={s.sub}>{canAdd ? 'Start it, then request drugs from the pharmacy.' : 'Ask the pharmacy to add it under Drug stock → Places.'}</span></span>
      {canAdd && <button type="button" style={{ ...s.btn, ...s.pri }} onClick={startHere}>Keep stock here</button>}
    </div>
  )

  return (
    <div>
      {err && <div role="alert" style={s.err}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
        <div role="tablist" aria-label="Drugs" style={{ display: 'inline-flex', border: `1px solid ${C.border}`, borderRadius: 8, overflow: 'hidden' }}>
          {tabs.map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={current === k} onClick={() => { setView(k); setErr('') }}
              style={{ ...s.btn, borderRadius: 0, background: current === k ? C.primary : C.surface, color: current === k ? '#fff' : C.text }}>{l}</button>
          ))}
        </div>
        {!named && <span style={s.sub}>Your pharmacy: <b style={{ color: C.text }}>{own.name}</b> ·</span>}
        <span style={s.sub}>Supplied by <b style={{ color: C.text }}>{supplier}</b></span>
        {waiting > 0 && current === 'stock' && <Chip tone="blue">{waiting} on the way</Chip>}
      </div>
      {(
        <div style={{ ...s.card, ...s.sub, marginBottom: 10 }}>
          <b style={{ color: C.text }}>{own.name}</b> · {team.length
            ? <>Working here: {team.map((x) => `${x.full_name} (${/technolog|technician/i.test(`${x.role} ${x.job_title}`) ? 'pharm tech' : 'pharmacist'})`).join(', ')}</>
            : isPharmacyPlace ? <>No pharmacist posted yet. Post one under Drug stock → Pharmacies &amp; places.</> : <>No pharm tech posted; doctors and nurses give from this shelf.</>}
          {isPharmacyPlace && <>{' · '}Serves {(own.departments || []).join(', ') || 'everyone'}</>}
          {' · '}Every dispense and every dose given is recorded with who did it.
        </div>
      )}
      {current === 'orders' ? <PlaceOrders hospitalId={hospitalId} place={own} navigate={navigate} />
        : current === 'stock' ? <StockTab {...ctx} fixedPlace={own.name} />
          : <RequestsTab {...ctx} onlyPlace={own.name} onChanged={() => setTick((t) => t + 1)} />}
    </div>
  )
}
