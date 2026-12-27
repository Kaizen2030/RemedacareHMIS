// Lab work by patient: one row per patient however many tests they have. Clicking a patient opens all their tests with
// the results, the normal ranges and the next step for each.
import { useEffect, useMemo, useState } from 'react'
import { useNarrow } from '../../ui'
import PayModePicker from '../../components/PayModePicker'
import { groupLabPatients, isOpenTest, patientKey, resultRows } from '../../utils/labPatients'

const PAGE = 20
const FLAG = { low: ['Low', '#B54708', '#FFFAEB'], high: ['High', '#B54708', '#FFFAEB'], critical: ['Critical', '#B42318', '#FEF3F2'], abnormal: ['Abnormal', '#B54708', '#FFFAEB'], normal: ['Normal', '#027A48', '#ECFDF3'] }
const PRIORITY = { STAT: ['#FEF3F2', '#B42318'], Urgent: ['#FFFAEB', '#B54708'] }
const STATUS = {
  All: ['All patients', () => true],
  Pending: ['Waiting', (p) => p.waiting],
  'In Progress': ['In progress', (p) => p.processing],
  Complete: ['All done', (p) => p.done === p.total],
  Critical: ['Critical', (p) => p.critical],
}
const th = { textAlign: 'left', padding: '9px 12px', fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', borderBottom: '1px solid #EAECF0', background: '#F9FAFB' }
const td = { padding: '9px 12px', fontSize: 13, color: '#344054', verticalAlign: 'middle' }
const cell = { padding: '8px 16px', fontSize: 13, color: '#344054', verticalAlign: 'top', overflowWrap: 'anywhere' }
const ellipsis = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
const Tag = ({ bg = '#F2F4F7', color = '#344054', children }) => <span style={{ background: bg, color, padding: '2px 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>

export default function LabOrdersTab({
  styles, filterStatus, setFilterStatus, search, setSearch, dateFrom, setDateFrom, dateTo, setDateTo, filterSource, setFilterSource, filterPriority, setFilterPriority,
  filterCategory, setFilterCategory, labTestCategories = [], tests = [], filtered = [], patientsById = {}, selected, setSelected, invoices = [], hasLinkedLabInvoice, formatKES, statusColors = {},
  isCultureSensitivityTest, getAgingMeta, getPatientNumber, getWorkflowStage, getStageActionLabel, advanceWorkflowStage, updateStatus, updateSampleStatus, collectSamples, getSampleStatusFromLabRow,
  openSampleLabelPrintWindow, openResultEntry, openAntibiogramModal, printLabResultReport, setAssignTech, setShowAssignModal,
}) {
  const phone = useNarrow(720)
  const [openKey, setOpenKey] = useState(null)
  const [more, setMore] = useState(null)
  const [page, setPage] = useState(0)

  const everyone = useMemo(() => groupLabPatients(tests, patientsById), [tests, patientsById])
  const matching = useMemo(() => {
    const keys = new Set(filtered.map(patientKey))
    return everyone.filter((p) => keys.has(p.key))
  }, [everyone, filtered])
  const rows = matching.filter((STATUS[filterStatus] || STATUS.All)[1])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const open = openKey ? everyone.find((p) => p.key === openKey) || null : null

  useEffect(() => { setPage(0) }, [search, filterStatus, filterSource, filterPriority, filterCategory, dateFrom, dateTo])
  // a scanned barcode, a dashboard link or a result being entered opens that patient
  useEffect(() => { if (selected?.id) setOpenKey(patientKey(selected)) }, [selected?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const show = (key) => { setSelected(null); setMore(null); setOpenKey(key === openKey ? null : key) }

  const billTag = (items) => {
    const bills = [...new Set(items.map((t) => invoices.find((inv) => hasLinkedLabInvoice([inv], t))).filter(Boolean))]
    if (!bills.length) return null
    const due = bills.filter((b) => !b.insurer && b.status !== 'Paid').reduce((sum, b) => sum + Number(b.balance_kes || 0), 0)
    if (due > 0) return <Tag bg="#FFFAEB" color="#B54708">Unpaid {formatKES(due)}</Tag>
    const insurer = bills.find((b) => b.insurer)?.insurer
    return insurer ? <Tag bg="#EFF8FF" color="#175CD3">Billed to {insurer}</Tag> : <Tag bg="#ECFDF3" color="#027A48">Paid</Tag>
  }
  const who = (p) => [p.patient ? getPatientNumber(p.patient) : p.items[0].patient_id ? '' : 'Walk-in', p.patient?.age && `${p.patient.age} y`, p.patient?.gender].filter(Boolean).join(' · ')
  const btn = { ...styles.pageBtn, whiteSpace: 'nowrap' }
  const box = phone ? { ...cell, padding: '8px 2px 8px 12px', fontSize: 12.5 } : cell
  const primary = { ...btn, background: '#0F6E56', borderColor: '#0F6E56', color: '#fff' }
  const enter = (t) => (isCultureSensitivityTest(t.test_type, t.category) ? openAntibiogramModal(t) : openResultEntry(t))

  const nextStep = (t) => {
    const stage = getWorkflowStage(t)
    if (stage === 'Ordered') return <button type="button" style={btn} onClick={() => advanceWorkflowStage(t)}>Sample collected</button>
    if (stage === 'Sample Collected') return <button type="button" style={btn} onClick={() => updateStatus(t, 'In Progress')}>Start test</button>
    if (stage === 'Processing') return <button type="button" style={primary} onClick={() => enter(t)}>Enter result</button>
    if (stage === 'Results Ready') return <button type="button" style={btn} onClick={() => advanceWorkflowStage(t)}>{getStageActionLabel(t)}</button>
    return null
  }

  const testBlock = (t) => {
    const pending = isOpenTest(t)
    const cancelled = t.status === 'Cancelled'
    const stage = getWorkflowStage(t)
    const expanded = more === t.id
    const all = resultRows(t)
    const single = all.length === 1
    // a panel such as kidney function has many measurements: hidden until there is a result or "More" is pressed
    const list = pending && !single && !expanded ? [] : all.filter((r) => pending || r.value || single)
    const table = expanded || list.some((r) => r.value) || !pending
    const tone = statusColors[t.status] || statusColors.Pending || {}
    const sample = getSampleStatusFromLabRow(t)
    const extra = pending ? '' : [single && t.result_value && t.result_text !== t.result_value && t.result_text, t.result_notes].filter(Boolean).join('\n')
    const details = [['Ordered', t.ordered_at && new Date(t.ordered_at).toLocaleString('en-KE')], ['By', t.ordered_by], ['Category', t.category], ['Barcode', t.sample_barcode || 'none yet'], ['Sample', sample],
      ['Technician', t.assigned_to || 'not assigned'], ['Done by', t.performed_by], ['Notes', t.notes]].filter(([, v]) => v)
    const actions = (
      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {nextStep(t)}
        <button type="button" style={btn} aria-expanded={expanded} aria-label={`${expanded ? 'Less' : 'More'} for ${t.test_type || 'test'}`} onClick={() => setMore(expanded ? null : t.id)}>{expanded ? 'Less' : 'More'}</button>
      </span>
    )
    return (
      <article key={t.id} data-lab-test={t.id} aria-label={t.test_type || 'Lab test'} style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, boxShadow: '0 1px 3px rgba(16,24,40,.08)', overflow: 'hidden', minWidth: 0, display: 'flex', flexDirection: 'column', gridColumn: table ? '1 / -1' : undefined }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '14px 16px 10px' }}>
          <b style={{ fontSize: 13.5, color: '#101828', overflowWrap: 'anywhere' }}>{!pending && !cancelled && <span aria-hidden="true" style={{ color: '#027A48' }}>✓ </span>}{t.test_type || t.test_name || 'Lab test'}</b>
          <Tag bg={tone.bg} color={tone.color}>{stage === 'Ordered' ? 'Waiting for sample' : pending || stage === 'Reviewed' ? stage : t.status}</Tag>
          {pending && PRIORITY[t.priority] && <Tag bg={PRIORITY[t.priority][0]} color={PRIORITY[t.priority][1]}>{t.priority}</Tag>}
          {table && <span style={{ marginLeft: 'auto' }}>{actions}</span>}
        </div>
        {!table && (
          <>
            <div style={{ padding: '0 16px 12px', fontSize: 12.5, color: '#475467', flex: 1 }}>
              {single ? <>Normal: {all[0].range || 'not set'}{all[0].usual && all[0].range && <span style={{ color: '#667085', fontSize: 11.5 }}> (usual)</span>}</> : `${all.length} measurements`}
            </div>
            <div style={{ padding: '0 16px 14px' }}>{actions}</div>
          </>
        )}
        {table && (
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <thead><tr>{[['Test', '27%'], ['Result', '27%'], [phone ? 'Normal' : 'Normal range', '28%'], ['Flag', '18%']].map(([h, width]) => <th key={h} style={{ ...th, width, padding: phone ? '6px 2px 6px 12px' : '6px 16px', background: 'none', borderBottom: 'none' }}>{h}</th>)}</tr></thead>
            <tbody>
              {list.map((r, i) => (
                <tr key={r.label || i} style={{ borderTop: '1px solid #F2F4F7' }}>
                  <td style={box}>{r.label || 'Result'}</td>
                  <td style={{ ...box, whiteSpace: 'pre-wrap', fontWeight: r.value ? 700 : 400, color: !r.value ? '#667085' : r.flag && r.flag !== 'normal' ? FLAG[r.flag][1] : '#101828' }}>{r.value ? `${r.value}${r.unit ? ` ${r.unit}` : ''}` : pending ? 'No result yet' : '—'}</td>
                  <td style={{ ...box, color: '#475467' }} title={r.usual && r.range ? 'Usual adult range. The lab can type its own when entering the result.' : undefined}>
                    {r.range || 'Not set'}{r.usual && r.range && <span style={{ color: '#667085', fontSize: 11.5 }}> (usual)</span>}
                  </td>
                  <td style={box}>{r.value && r.flag ? <Tag bg={FLAG[r.flag][2]} color={FLAG[r.flag][1]}>{FLAG[r.flag][0]}</Tag> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {extra && <div style={{ margin: '6px 16px 16px', padding: '10px 12px', background: '#F9FAFB', borderRadius: 8, fontSize: 12.5, color: '#344054', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{extra}</div>}
        {expanded && (
          <div style={{ padding: '12px 16px 16px', borderTop: '1px solid #EAECF0' }}>
            <div style={{ fontSize: 12, color: '#475467', lineHeight: 1.7, marginBottom: 8 }}>{details.map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" style={btn} onClick={() => enter(t)}>{pending ? 'Enter result now' : 'Change result'}</button>
              {pending && stage !== 'Processing' && stage !== 'Sample Collected' && <button type="button" style={btn} onClick={() => updateStatus(t, 'In Progress')}>In progress</button>}
              {pending && sample === 'Ordered' && <button type="button" style={btn} onClick={() => updateSampleStatus(t, 'Collected')}>Update sample status</button>}
              <button type="button" style={btn} onClick={() => { setSelected(t); setAssignTech(t.assigned_to || ''); setShowAssignModal(true) }}>Assign technician</button>
              <button type="button" style={btn} onClick={() => openSampleLabelPrintWindow(t, patientsById[t.patient_id] || {})}>Print label</button>
              <button type="button" style={btn} onClick={() => printLabResultReport(t)}>Print report</button>
            </div>
          </div>
        )}
      </article>
    )
  }
  const testGroup = (title, items) => items.length > 0 && (
    <section aria-label={title} style={{ marginBottom: 18 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: '#344054' }}>{title} ({items.length})</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 14 }}>{items.map(testBlock)}</div>
    </section>
  )

  const uncollected = open ? open.items.filter((t) => isOpenTest(t) && getWorkflowStage(t) === 'Ordered') : []
  // the visit still being worked on: its "Pays by" can be asked and changed here before the lab bill is made
  const payVisit = open ? (open.items.find((t) => t.visit_id && isOpenTest(t)) || null) : null
  const panel = open && (
    <aside aria-label="Patient lab tests" style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'hidden', minWidth: 0, position: phone ? 'static' : 'sticky', top: 8 }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid #EAECF0', background: open.critical ? '#FEF3F2' : '#fff' }}>
        {phone && <button type="button" style={{ ...btn, marginBottom: 8 }} onClick={() => show(open.key)}>← All patients</button>}
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: '#101828' }}>{open.name}</div>
            <div style={{ fontSize: 12.5, color: '#475467' }}>{[who(open), `${open.done} of ${open.total} tests done`].filter(Boolean).join(' · ')}</div>
          </div>
          {billTag(open.items)}
          {!phone && <button type="button" aria-label="Close patient" onClick={() => show(open.key)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: 18, color: '#667085', lineHeight: 1 }}>×</button>}
        </div>
        {payVisit && <div style={{ marginTop: 8 }}><PayModePicker key={payVisit.visit_id} visit={{ id: payVisit.visit_id, payment_method: payVisit.payment_method }} patient={patientsById[payVisit.patient_id]} /></div>}
        {uncollected.length > 1 && <button type="button" style={{ ...primary, marginTop: 8 }} onClick={() => collectSamples(uncollected)}>All {uncollected.length} samples collected</button>}
      </div>
      <div style={{ overflow: 'auto', maxHeight: phone ? 'none' : 'calc(var(--screen-h, 100vh) - 190px)', background: '#F9FAFB', padding: '16px 16px 2px' }}>
        {testGroup('Still to do', open.items.filter(isOpenTest))}
        {testGroup('Done', open.items.filter((t) => !isOpenTest(t) && t.status !== 'Cancelled'))}
        {testGroup('Cancelled', open.items.filter((t) => t.status === 'Cancelled'))}
      </div>
    </aside>
  )
  if (phone && open) return panel

  const slim = Boolean(open) || phone
  const cols = slim ? [['Patient', '56%'], ['Tests', '22%'], ['Waiting', '22%']] : [['Patient', '24%'], ['Tests asked for', '34%'], ['Done', '12%'], ['Waiting', '12%'], ['Bill', '18%']]
  const list = (
    <div style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'hidden', minWidth: 0 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
        <thead><tr>{cols.map(([h, width]) => <th key={h} style={{ ...th, width }}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.slice(cur * PAGE, cur * PAGE + PAGE).map((p) => {
            const finished = p.done === p.total
            const aging = getAgingMeta({ ordered_at: p.since })
            const names = p.items.map((t) => t.test_type || t.test_name).filter(Boolean)
            const on = p.key === openKey
            const edge = p.critical || (!finished && p.priority === 'STAT') ? '#D92D20' : !finished && p.priority === 'Urgent' ? '#F79009' : null
            return (
              <tr key={p.key} aria-selected={on} onClick={() => show(p.key)} style={{ cursor: 'pointer', borderTop: '1px solid #F2F4F7', background: on ? '#F0F7F4' : '#fff', boxShadow: edge ? `inset 3px 0 0 ${edge}` : undefined }}>
                <td style={td}>
                  <button type="button" onClick={(e) => { e.stopPropagation(); show(p.key) }} style={{ border: 0, background: 'none', padding: 0, font: 'inherit', fontWeight: 700, color: '#101828', cursor: 'pointer', textAlign: 'left' }}>{p.name}</button>
                  {!finished && PRIORITY[p.priority] && <span style={{ marginLeft: 6 }}><Tag bg={PRIORITY[p.priority][0]} color={PRIORITY[p.priority][1]}>{p.priority}</Tag></span>}
                  {p.critical && <span style={{ marginLeft: 6 }}><Tag bg="#FEF3F2" color="#B42318">Critical</Tag></span>}
                  <div style={{ fontSize: 12, color: '#667085', ...ellipsis }}>{who(p)}</div>
                </td>
                {!slim && <td style={td}><div style={ellipsis} title={names.join(', ')}>{names.slice(0, 3).join(', ')}{names.length > 3 ? ` +${names.length - 3}` : ''}</div></td>}
                <td style={{ ...td, whiteSpace: 'nowrap' }}><b style={{ color: finished ? '#027A48' : '#101828' }}>{p.done} of {p.total}</b>{slim ? ' done' : ''}</td>
                <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 700, color: finished ? '#667085' : aging.overFourHours ? '#B42318' : '#101828' }}>{finished ? 'Finished' : aging.label}</td>
                {!slim && <td style={td}>{billTag(p.items)}</td>}
              </tr>
            )
          })}
          {!rows.length && <tr><td colSpan={cols.length} style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>No patients match these dates and filters.</td></tr>}
        </tbody>
      </table>
      {rows.length > PAGE && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', padding: '8px 12px', borderTop: '1px solid #EAECF0', fontSize: 12.5, color: '#475467' }}>
          <span>{cur * PAGE + 1}–{Math.min(rows.length, (cur + 1) * PAGE)} of {rows.length} patients</span>
          <button type="button" style={{ ...btn, opacity: cur ? 1 : 0.5 }} disabled={!cur} onClick={() => setPage(cur - 1)}>‹ Previous</button>
          <span>Page {cur + 1} of {pages}</span>
          <button type="button" style={{ ...btn, opacity: cur < pages - 1 ? 1 : 0.5 }} disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next ›</button>
        </div>
      )}
    </div>
  )

  const field = { ...styles.input, padding: '7px 10px', minWidth: 0 }
  const pick = (label, value, set, options) => <select style={field} aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
  return (
    <section>
      <div role="group" aria-label="Patients by progress" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {Object.entries(STATUS).map(([id, [text, test]]) => {
          const on = filterStatus === id
          return <button key={id} type="button" aria-pressed={on} onClick={() => setFilterStatus(id)} style={{ fontSize: 12.5, fontWeight: 600, padding: '5px 12px', borderRadius: 999, cursor: 'pointer', border: `1px solid ${on ? '#0F6E56' : '#D0D5DD'}`, background: on ? '#0F6E56' : '#fff', color: on ? '#fff' : '#344054' }}>{text} {matching.filter(test).length}</button>
        })}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: phone ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(220px, 2fr) repeat(5, minmax(110px, 1fr))', gap: 8, marginBottom: 12 }}>
        <input style={{ ...field, ...(phone ? { gridColumn: '1 / -1' } : {}) }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Patient, number, phone, test or barcode" aria-label="Search lab orders" />
        {pick('Filter by priority', filterPriority, setFilterPriority, [['All', 'All priorities'], ['Routine', 'Routine'], ['Urgent', 'Urgent'], ['STAT', 'STAT']])}
        {pick('Filter by category', filterCategory, setFilterCategory, [['All', 'All categories'], ...labTestCategories.map((c) => [c, c])])}
        {pick('Filter by source', filterSource, setFilterSource, [['All', 'All sources'], ['Doctor', 'Doctor'], ['Walk-in', 'Walk-in']])}
        <input style={{ ...field, ...(phone ? { gridColumn: 1 } : {}) }} type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date" />
        <input style={field} type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: open ? 'minmax(0, 2fr) minmax(0, 3fr)' : 'minmax(0, 1fr)', gap: 14, alignItems: 'start' }}>{list}{panel}</div>
    </section>
  )
}
