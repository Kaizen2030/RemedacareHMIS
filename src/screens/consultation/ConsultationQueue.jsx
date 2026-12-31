import { useEffect, useMemo, useRef } from 'react'
import { isForMe, startedLabel, wardPlace } from '../../utils/openVisits'

const AVATAR_COLORS = ['#E1F5EE', '#E3F0FB', '#EAF5EF', '#FFF3DC', '#FCEBEB', '#EAF3DE']

export default function ConsultationQueue({
  visits = [],
  inpatients = [],
  me = null,
  search = '',
  setSearch = () => {},
  filterSpec = 'All',
  setFilterSpec = () => {},
  selected,
  onSelect = () => {},
  patientHits = [],
  onOpenPatient = () => {},
  loading,
  refresh = () => {},
  styles = {},
}) {
  const specCounts = useMemo(() => {
    const counts = {}
    visits.forEach(visit => {
      const key = visit.speciality || 'Unassigned'
      counts[key] = (counts[key] || 0) + 1
    })
    return counts
  }, [visits])

  const mine = useMemo(() => visits.filter(v => isForMe(v, me)), [visits, me])
  // a doctor starts on their own patients; All is one click away
  const chose = useRef(false)
  useEffect(() => {
    if (!chose.current && me && mine.length) { chose.current = true; setFilterSpec('__me') }
  }, [me, mine.length, setFilterSpec])

  const filtered = useMemo(() => {
    return visits.filter(visit => {
      if (filterSpec === '__me') return isForMe(visit, me) && (visit.patients?.full_name || '').toLowerCase().includes(search.toLowerCase())
      const name = visit.patients?.full_name?.toLowerCase() || ''
      const matchSearch = name.includes(search.toLowerCase()) || visit.visit_number?.includes(search)
      const matchSpec = filterSpec === 'All' || visit.speciality === filterSpec
      return matchSearch && matchSpec
    })
  }, [visits, search, filterSpec, me])

  const inpatientsShown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const onQueue = new Set(visits.map(v => v.id))
    return inpatients.filter(v => !onQueue.has(v.id) && (!q || String(v.patients?.full_name || '').toLowerCase().includes(q) || String(v.visit_number || '').toLowerCase().includes(q)))
  }, [inpatients, visits, search])

  // patients found in the whole register who are not on the queue now
  const others = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (q.length < 2) return []
    const queued = new Set([...visits, ...inpatients].map(v => String(v.patient_id)))
    return patientHits.filter(p => !queued.has(String(p.id)) && [p.full_name, p.patient_number, p.phone].some(x => String(x || '').toLowerCase().includes(q)))
  }, [patientHits, visits, search])

  return (
    <div style={styles.leftPanel}>
      <div style={styles.panelHeader}>
        <div>
          <div style={styles.panelTitle}>Doctor Queue</div>
          <div style={styles.panelSub}>{visits.filter(v => v.status !== 'Lab' && v.status !== 'Radiology').length} ready · {visits.filter(v => v.status === 'Lab' || v.status === 'Radiology').length} at lab or imaging</div>
        </div>
        <button style={styles.refreshBtn} onClick={refresh}>
          ↻
        </button>
      </div>

      <div style={{ position: 'relative', marginBottom: '10px' }}>
        <input
          style={{ ...styles.input, paddingLeft: '30px', fontSize: '13px' }}
          placeholder="Search any patient: name, number or phone"
          aria-label="Search patients"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {me && (
          <button
            type="button"
            title={`Assigned to you or sent to ${me.department || 'your department'}`}
            style={{ ...styles.chip, ...(filterSpec === '__me' ? styles.chipActive : {}) }}
            onClick={() => { chose.current = true; setFilterSpec(filterSpec === '__me' ? 'All' : '__me') }}
          >
            For me ({mine.length})
          </button>
        )}
        <button
          style={{ ...styles.chip, ...(filterSpec === 'All' ? styles.chipActive : {}) }}
          onClick={() => { chose.current = true; setFilterSpec('All') }}
        >
          All ({visits.length})
        </button>
        {Object.entries(specCounts).map(([spec, count]) => (
          <button
            key={spec}
            style={{ ...styles.chip, ...(filterSpec === spec ? styles.chipActive : {}) }}
            onClick={() => { chose.current = true; setFilterSpec(filterSpec === spec ? 'All' : spec) }}
          >
            {spec} ({count})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div style={styles.emptyQueue}>
          <div style={{ fontSize: '32px' }}></div>
          <div style={{ marginTop: '8px', fontSize: '13px', color: '#999' }}>{search.trim() ? 'No one on the queue matches' : 'No patients in queue'}</div>
        </div>
      ) : (
        filtered.map((visit, index) => {
          const patient = visit.patients || {}
          const isSelected = selected?.id === visit.id
          return (
            <div
              key={visit.id}
              style={{ ...styles.queueItem, ...(isSelected ? styles.queueItemActive : {}) }}
              onClick={() => onSelect(visit)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{ ...styles.avatar, background: AVATAR_COLORS[index % AVATAR_COLORS.length], flexShrink: 0 }}
                >
                  {patient.full_name?.charAt(0)?.toUpperCase()}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 600,
                      fontSize: '13px',
                      color: isSelected ? '#0F6E56' : '#111',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {patient.full_name}
                  </div>
                  <div style={{ fontSize: '11px', color: '#888', marginTop: '2px' }}>
                    {patient.age && `${patient.age}y`} {patient.gender} • {visit.visit_type}
                  </div>
                  {visit.chief_complaint && (
                    <div
                      style={{
                        fontSize: '11px',
                        color: '#666',
                        marginTop: '2px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      💬 {visit.chief_complaint}
                    </div>
                  )}
                  {visit.speciality && (
                    <div style={{ fontSize: '10px', color: '#7B5EA7', marginTop: '2px', fontWeight: 600 }}>
                      {visit.speciality}
                    </div>
                  )}
                  {(visit.status === 'Lab' || visit.status === 'Radiology') ? (
                    <div style={{ fontSize: '10px', color: '#B54708', marginTop: '2px', fontWeight: 700 }}>
                      {visit.status === 'Lab' ? 'At the lab · results pending' : 'At imaging · report pending'}
                    </div>
                  ) : visit.lab_requested && (
                    <div style={{ fontSize: '10px', color: '#0F6E56', marginTop: '2px', fontWeight: 700 }}>
                      🔬 Returning from Lab
                    </div>
                  )}
                  {startedLabel(visit) && (
                    <div style={{ fontSize: '10px', color: '#475467', marginTop: '2px', fontWeight: 600 }}>{startedLabel(visit)}</div>
                  )}
                  {(visit.admission_fee || visit.admission_payment_method) && (
                    <div
                      style={{
                        fontSize: '10px',
                        color: '#555',
                        marginTop: '4px',
                        display: 'flex',
                        gap: '10px',
                        flexWrap: 'wrap',
                      }}
                    >
                      {visit.admission_fee ? ( <span>💰 KES {parseFloat(visit.admission_fee || 0).toLocaleString()}</span> ) : null}
                      {visit.admission_payment_method ? <span>Payment: {visit.admission_payment_method}</span> : null}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end', flexShrink: 0 }}>
                {visit.priority === 'Emergency' && <span style={{ ...styles.pill, background: '#FCEBEB', color: '#A32D2D', fontSize: '10px' }}></span>}
                {visit.priority === 'Urgent' && (
                  <span style={{ ...styles.pill, background: '#FFF3DC', color: '#C07000', fontSize: '10px' }}>⚡</span>
                )}
              </div>
            </div>
          )
        })
      )}
      {inpatientsShown.length > 0 && (
        <section aria-label="Inpatients" style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 6px' }}>Inpatients ({inpatientsShown.length})</div>
          {inpatientsShown.map(visit => (
            <button key={visit.id} type="button" onClick={() => onSelect(visit)} aria-pressed={selected?.id === visit.id}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: selected?.id === visit.id ? '#F0F7F4' : '#fff', border: `1px solid ${selected?.id === visit.id ? '#0F6E56' : '#E4E7EC'}`, borderRadius: 10, padding: '9px 12px', marginBottom: 6, cursor: 'pointer', font: 'inherit' }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#101828' }}>{visit.patients?.full_name || 'Patient'}</div>
              <div style={{ fontSize: 11, color: '#667085', marginTop: 2 }}>{wardPlace(visit)}{visit.assigned_doctor_name ? ` · ${visit.assigned_doctor_name}` : ''}</div>
            </button>
          ))}
        </section>
      )}
      {others.length > 0 && (
        <section aria-label="Other patients" style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', margin: '0 0 6px' }}>Other patients ({others.length})</div>
          {others.map(p => (
            <button key={p.id} type="button" onClick={() => onOpenPatient(p)} style={{ display: 'block', width: '100%', textAlign: 'left', background: '#fff', border: '1px solid #E4E7EC', borderRadius: 10, padding: '9px 12px', marginBottom: 6, cursor: 'pointer', font: 'inherit' }}>
              <div style={{ fontWeight: 600, fontSize: 13, color: '#101828' }}>{p.full_name}</div>
              <div style={{ fontSize: 11, color: '#667085', marginTop: 2 }}>{[p.patient_number, p.age && `${p.age}y`, p.gender].filter(Boolean).join(' · ')} · history</div>
            </button>
          ))}
        </section>
      )}
    </div>
  )
}
