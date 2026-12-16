import { Fragment, useEffect, useState } from 'react'
import { useNarrow } from '../../ui'
import PharmacyPatientHistory from './PharmacyPatientHistory'
import { DrugPhotoStack } from '../../components/DrugPhoto'

const lineStatus = rx => rx.status || (rx.dispensed_by || rx.dispensed_at ? 'Released' : 'Pending')

// One status per patient: anything still to review wins, then waiting to be released, then dispensed.
export function queueStatus(group) {
  const statuses = group.drugs.map(lineStatus)
  if (statuses.includes('Pending')) return { label: 'Pending', color: 'yellow' }
  if (statuses.includes('Approved')) return { label: 'Waiting', color: 'blue' }
  if (statuses.includes('Released')) return { label: 'Dispensed', color: 'green' }
  return { label: 'Rejected', color: 'red' }
}

// Minutes since the oldest line that is not yet dispensed (null once everything is done).
export function waitingMinutes(group, now = Date.now()) {
  const open = group.drugs.filter(rx => ['Pending', 'Approved'].includes(lineStatus(rx)))
  if (!open.length) return null
  const oldest = Math.min(...open.map(rx => new Date(rx.created_at || now).getTime()))
  return Math.max(0, Math.floor((now - oldest) / 60000))
}

export function formatWait(minutes) {
  if (minutes === null || minutes === undefined) return '—'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ${minutes % 60} min`
  return `${Math.floor(hours / 24)} d ${hours % 24} h`
}

const waitColor = (minutes, C) => (minutes === null ? C.sub : minutes >= 60 ? C.danger : minutes >= 30 ? C.warn : C.text)
const sexShort = gender => (gender ? String(gender).trim().charAt(0).toUpperCase() : '—')

export default function PharmacyDispenseQueue({
  rxSearch,
  setRxSearch,
  departmentFilter = 'All departments',
  setDepartmentFilter = () => {},
  pharmacyDepartments = [],
  rxFilter,
  setRxFilter,
  filteredGroups = [],
  statusCounts = {},
  loading,
  expandedGroups = {},
  toggleGroup,
  getRxMeta,
  actionBusy,
  canApprovePrescription,
  canReleaseDrugs,
  handleApprove,
  setRejectModal,
  openReleaseModal,
  FILTERS = [],
  C,
  css,
  EmptyState,
  PatientGroupCard,
  Badge,
  onSubstitute = null,
}) {
  const totalLines = filteredGroups.reduce((sum, group) => sum + group.drugs.length, 0)
  const phone = useNarrow(720)
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(timer) }, [])
  // Longest wait first; finished patients after.
  const rows = filteredGroups.map(group => ({ group, status: queueStatus(group), wait: waitingMinutes(group, now) }))
    .sort((a, b) => (b.wait ?? -1) - (a.wait ?? -1))
  const card = group => (
    <>
    <PharmacyPatientHistory group={group} />
    <PatientGroupCard
      group={group}
      expanded
      onToggle={() => toggleGroup(group.key)}
      getRxMeta={getRxMeta}
      actionBusy={actionBusy}
      canApprovePrescription={canApprovePrescription}
      canReleaseDrugs={canReleaseDrugs}
      onApprove={handleApprove}
      onReject={rx => setRejectModal({ rx, group })}
      onRelease={openReleaseModal}
      onSubstitute={onSubstitute}
    />
    </>
  )
  const packs = group => <DrugPhotoStack drugs={group.drugs.map(rx => ({ id: rx.id, name: rx.drug_name, item: getRxMeta(rx).stockItem }))} />
  const viewButton = group => (
    <button
      type="button"
      style={{ ...css.btn, ...(expandedGroups[group.key] ? css.btnPri : css.btnSoft), padding: '7px 14px' }}
      aria-expanded={!!expandedGroups[group.key]}
      onClick={() => toggleGroup(group.key)}
    >
      {expandedGroups[group.key] ? 'Close' : 'View'}
    </button>
  )

  const approved = group => group.drugs.filter(rx => lineStatus(rx) === 'Approved')
  const value = group => group.drugs.reduce((sum, rx) => sum + Number(getRxMeta(rx).lineTotal || 0), 0)
  const about = group => [group.patientNumber || group.visitNumber, [group.age ? `${group.age}y` : null, group.gender ? sexShort(group.gender) : null].filter(Boolean).join(' '),
    group.latestVitals?.weight_kg ? `${Number(group.latestVitals.weight_kg)} kg` : null, group.latestVitals?.height_cm ? `${Number(group.latestVitals.height_cm)} cm` : null].filter(Boolean).join(' · ')
  const small = { ...css.btn, padding: '4px 10px', fontSize: '12px', minWidth: '68px' }
  // One button per patient, named after the next step. Clicking the row opens the details too.
  const action = (group, status) => {
    if (expandedGroups[group.key]) return <button type="button" aria-expanded style={{ ...small, ...css.btnGhost }} onClick={() => toggleGroup(group.key)}>Close</button>
    if (status.label === 'Waiting' && canReleaseDrugs) return <button type="button" disabled={actionBusy} style={{ ...small, ...css.btnPri }} onClick={() => openReleaseModal(group, approved(group))}>Release</button>
    return <button type="button" aria-expanded={false} style={{ ...small, ...css.btnGhost, ...(status.label === 'Pending' ? { color: C.primary, borderColor: C.primary } : {}) }} onClick={() => toggleGroup(group.key)}>{status.label === 'Pending' ? 'Review' : 'View'}</button>
  }
  const cell = { ...css.td, padding: '6px 12px', fontSize: '12.5px', verticalAlign: 'middle' }
  const head = { ...css.th, padding: '6px 12px', textTransform: 'none', letterSpacing: 0, fontWeight: 600 }

  return (
    <div>
      <div style={{ ...css.toolbar, justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
        <div style={css.segments}>
          {FILTERS.map(filter => (
            <button
              key={filter}
              type="button"
              aria-pressed={rxFilter === filter}
              style={{ ...css.segment, ...(rxFilter === filter ? css.segmentActive : {}) }}
              onClick={() => setRxFilter(filter)}
            >
              {filter} ({statusCounts[filter] ?? 0})
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flex: phone ? '1 1 100%' : '0 1 430px' }}>
          <input
            style={{ ...css.input, padding: '5px 10px', fontSize: '12px', width: 'auto', flex: '1 1 200px' }}
            placeholder="Patient, doctor, visit no. or drug"
            aria-label="Search prescriptions"
            value={rxSearch}
            onChange={e => setRxSearch(e.target.value)}
          />
          <select
            style={{ ...css.input, ...css.small }}
            value={departmentFilter}
            onChange={event => setDepartmentFilter(event.target.value)}
            aria-label="Filter prescriptions by requesting department"
          >
            <option>All departments</option>
            {pharmacyDepartments.map(department => <option key={department}>{department}</option>)}
          </select>
        </div>
      </div>

      {phone && filteredGroups.length > 0 && (
        <div style={{ fontSize: '12px', color: C.sub, marginBottom: '12px' }}>
          <strong>{filteredGroups.length}</strong> patient{filteredGroups.length !== 1 ? 's' : ''} · <strong>{totalLines}</strong> drug line{totalLines !== 1 ? 's' : ''}
        </div>
      )}

      {loading ? (
        <EmptyState title="Loading pharmacy queue..." text="We are collecting prescriptions and stock details." />
      ) : filteredGroups.length === 0 ? (
        <EmptyState title="No prescriptions here" text="New prescriptions from consultants will appear here." />
      ) : (
        phone ? (
          <div style={css.groupList} aria-label="Pharmacy patients">
            {rows.map(({ group, status, wait }) => (
              <div key={group.key}>
                <div style={{ ...css.card, padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '15px', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{group.patientName}</div>
                      <div style={{ fontSize: '12px', color: C.sub, marginTop: '3px' }}>
                        {[group.age ? `${group.age}y` : null, group.gender ? sexShort(group.gender) : null, group.latestVitals?.weight_kg ? `${group.latestVitals.weight_kg} kg` : null, group.latestVitals?.height_cm ? `${group.latestVitals.height_cm} cm` : null].filter(Boolean).join(' · ') || '—'}
                      </div>
                    </div>
                    <Badge color={status.color} label={status.label} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'center', marginTop: '10px' }}>
                    <div style={{ fontSize: '12px', color: C.sub, minWidth: 0 }}>
                      <div>#{group.patientNumber || group.visitNumber || '—'}{group.doctor ? ` · Dr. ${group.doctor}` : ''}</div>
                      <div style={{ marginTop: '2px', color: waitColor(wait, C), fontWeight: 700 }}>{wait === null ? 'Done' : `Waiting ${formatWait(wait)}`}</div>
                    </div>
                    {packs(group)}
                    {viewButton(group)}
                  </div>
                </div>
                {expandedGroups[group.key] && <div style={{ marginTop: '8px' }}>{card(group)}</div>}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ ...css.card, overflowX: 'auto' }}>
            <table style={css.table} aria-label="Pharmacy patients">
              <thead>
                <tr>
                  {['Patient', 'Department', 'Doctor', 'Prescription', 'Value (KES)', 'Waiting', 'Status', 'Action'].map(name => <th key={name} style={{ ...head, textAlign: ['Value (KES)', 'Waiting', 'Action'].includes(name) ? 'right' : 'left' }}>{name}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ group, status, wait }) => (
                  <Fragment key={group.key}>
                    <tr style={{ cursor: 'pointer', ...(expandedGroups[group.key] ? { background: C.bg } : {}) }} onClick={event => { if (!event.target.closest('button, a')) toggleGroup(group.key) }}>
                      <td style={cell}>
                        <div style={{ fontWeight: 600 }}>{group.patientName}{group.allergies && <span title={group.allergies} style={{ marginLeft: '6px', color: C.danger, fontSize: '11px', fontWeight: 700 }}>Allergy</span>}</div>
                        <div style={{ fontSize: '11px', color: C.sub }}>{about(group) || '—'}</div>
                      </td>
                      <td style={cell}>{String(group.requestingDepartment || '—').replace(/ Pharmacy$/, '')}</td>
                      <td style={cell}>{group.doctor ? `Dr. ${group.doctor}` : '—'}</td>
                      <td style={cell}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <DrugPhotoStack size={22} max={1} drugs={group.drugs.slice(0, 1).map(rx => ({ id: rx.id, name: rx.drug_name, item: getRxMeta(rx).stockItem }))} />
                          <span title={group.drugs.map(rx => rx.drug_name).join('\n')}>{group.drugs[0]?.drug_name}{group.drugs.length > 1 && <span style={{ color: C.sub }}> +{group.drugs.length - 1} more</span>}</span>
                        </span>
                      </td>
                      <td style={{ ...cell, textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>{value(group).toLocaleString()}</td>
                      <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap', color: waitColor(wait, C) }}>{formatWait(wait)}</td>
                      <td style={cell}><Badge color={status.color} label={status.label} /></td>
                      <td style={{ ...cell, textAlign: 'right' }}>{action(group, status)}</td>
                    </tr>
                    {expandedGroups[group.key] && (
                      <tr><td colSpan={8} style={{ ...css.td, background: C.bg, padding: '10px' }}>{card(group)}</td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}
