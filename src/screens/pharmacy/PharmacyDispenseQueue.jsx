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
const num = (value, unit) => (value || value === 0 ? `${Number(value)} ${unit}` : '—')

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

  return (
    <div>
      <div style={css.toolbar}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <input
            style={css.input}
            placeholder="Search patient, department, doctor, visit number, or drug"
            value={rxSearch}
            onChange={e => setRxSearch(e.target.value)}
          />
        </div>
        <select
          style={{ ...css.input, width: 'auto', minWidth: '190px' }}
          value={departmentFilter}
          onChange={event => setDepartmentFilter(event.target.value)}
          aria-label="Filter prescriptions by requesting department"
        >
          <option>All departments</option>
          {pharmacyDepartments.map(department => <option key={department}>{department}</option>)}
        </select>
        <div style={css.chips}>
          {FILTERS.map(filter => (
            <button
              key={filter}
              style={{ ...css.chip, ...(rxFilter === filter ? css.chipActive : {}) }}
              onClick={() => setRxFilter(filter)}
            >
              {filter} ({statusCounts[filter] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {filteredGroups.length > 0 && (
        <div style={{ fontSize: '12px', color: C.sub, marginBottom: '12px' }}>
          <strong>{filteredGroups.length}</strong> patient{filteredGroups.length !== 1 ? 's' : ''} · <strong>{totalLines}</strong> drug line{totalLines !== 1 ? 's' : ''}
        </div>
      )}

      {loading ? (
        <EmptyState title="Loading pharmacy queue..." text="We are collecting prescriptions and stock details." />
      ) : filteredGroups.length === 0 ? (
        <EmptyState title="No prescriptions in this view" text="Try another filter or wait for new consultant prescriptions to arrive." />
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
                  {['Name', 'Age', 'Sex', 'Weight', 'Height', 'Track no.', 'Ordered by', 'Drugs', 'Waiting', 'Status', ''].map(head => <th key={head || 'action'} style={css.th}>{head}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ group, status, wait }) => (
                  <Fragment key={group.key}>
                    <tr style={expandedGroups[group.key] ? { background: '#F7FBF9' } : undefined}>
                      <td style={{ ...css.td, fontWeight: 700 }}>
                        {group.patientName}
                        {group.allergies && <div style={{ marginTop: '4px' }}><Badge color="red" label="Allergy" /></div>}
                      </td>
                      <td style={css.td}>{group.age ? `${group.age}y` : '—'}</td>
                      <td style={css.td}>{sexShort(group.gender)}</td>
                      <td style={css.td}>{num(group.latestVitals?.weight_kg, 'kg')}</td>
                      <td style={css.td}>{num(group.latestVitals?.height_cm, 'cm')}</td>
                      <td style={{ ...css.td, whiteSpace: 'nowrap' }}>{group.patientNumber || group.visitNumber || '—'}</td>
                      <td style={css.td}>{group.doctor ? `Dr. ${group.doctor}` : (group.requestingDepartment || '—')}</td>
                      <td style={{ ...css.td, whiteSpace: 'nowrap' }}>{packs(group)}</td>
                      <td style={{ ...css.td, whiteSpace: 'nowrap', fontWeight: 700, color: waitColor(wait, C) }}>{formatWait(wait)}</td>
                      <td style={css.td}><Badge color={status.color} label={status.label} /></td>
                      <td style={{ ...css.td, textAlign: 'right' }}>{viewButton(group)}</td>
                    </tr>
                    {expandedGroups[group.key] && (
                      <tr><td colSpan={11} style={{ ...css.td, background: '#F7FBF9', padding: '12px' }}>{card(group)}</td></tr>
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
