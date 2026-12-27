// Live patient queue for the desktop Patients page: stage counters with the longest wait (the bottleneck stands out),
// a red strip for emergencies, filter chips, one next-step button per row for the signed-in role, and pages of 20
// so a busy day with hundreds of visits stays fast. Everyone sees the same queue; "Waiting for me" shows the stages
// this role works on, so 10 nurses or 15 doctors each pick the next patient from the top.
import { useEffect, useMemo, useState } from 'react'
import { STEP_COLORS } from './patientHelpers'
import QueuePanel from './QueuePanel'

const STAGES = ['Registration', 'Vitals', 'Doctor', 'Lab', 'Pharmacy', 'Admission Requested', 'Admitted', 'Completed']
const DONE = ['Completed', 'Discharged', 'Cancelled', 'Closed']
const LONG = 45
const PAGE = 20
const PRIORITY = { Emergency: 0, Urgent: 1 }
const QUEUE_NAME = { Registration: 'Reception', Vitals: 'Triage queue', Doctor: 'Any doctor', Lab: 'Laboratory', Pharmacy: 'Pharmacy', 'Admission Requested': 'Ward desk', Admitted: 'Ward' }
const label = (st) => (st === 'Admission Requested' ? 'Admission' : st)

export const waitMinutes = (v, now = Date.now()) => {
  const t = new Date(v.status_changed_at || v.updated_at || v.created_at).getTime()
  return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60000)) : 0
}
const fmtWait = (m) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`)

/** Short warnings that change what staff do: minor, pregnancy, allergies, chronic conditions. */
export function rowWarnings(p = {}) {
  const out = []
  const chronic = String(p.chronic_conditions || '')
  const age = Number(p.age ?? (p.date_of_birth ? (Date.now() - Date.parse(p.date_of_birth)) / 31557600000 : NaN))
  if (p.is_minor || (Number.isFinite(age) && age < 18)) out.push(['Minor', '#1a6fb5'])
  if (/nitrate|isosorbide|glyceryl trinitrate|nitroglycerin/i.test(String(p.current_medications || p.medications || ''))) out.push(['On a nitrate', '#B42318'])
  const preg = chronic.match(/pregnan[^,;]*/i)
  if (preg) out.push([preg[0].replace(/^pregnancy/i, 'Pregnant'), '#7E22CE'])
  if (p.allergies && !/^none/i.test(String(p.allergies).trim())) out.push([`Allergy: ${String(p.allergies).split(/[,;]/)[0]}`, '#B42318'])
  const rest = chronic.split(/[,;]/).map((x) => x.trim()).filter((x) => x && !/pregnan/i.test(x)).slice(0, 2)
  if (rest.length) out.push([rest.join(' · '), '#B54708'])
  return out
}

export default function QueueBoard({ visits, shown, filterStatus, setFilterStatus, myStages = [], canStep, stepLabel, onStep, onOpen, onChronic, canChronic, hasChronic, hospitalId }) {
  const [picked, setPicked] = useState(null)
  const [chip, setChip] = useState('all')
  const [page, setPage] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])

  const open = visits.filter((v) => !DONE.includes(v.status))
  const stats = useMemo(() => STAGES.map((st) => {
    const at = visits.filter((v) => v.status === st)
    const longest = DONE.includes(st) ? 0 : Math.max(0, ...at.map((v) => waitMinutes(v, now)))
    return { st, n: at.length, longest, emerg: at.filter((v) => v.priority === 'Emergency').length }
  }), [visits, now])
  const bottleneck = stats.filter((x) => x.n && !['Completed', 'Admitted'].includes(x.st)).sort((a, b) => b.longest - a.longest)[0]
  const emergencies = open.filter((v) => v.priority === 'Emergency')
  const avgWait = open.length ? Math.round(open.reduce((a, v) => a + waitMinutes(v, now), 0) / open.length) : 0

  const payer = (v) => String(v.admission_payment_method || v.payment_method || v.patients?.insurer_name || v.patients?.insurance || (v.patients?.sha_member_no ? 'SHA' : '') || 'Cash')
  const chips = [
    ['all', `All ${shown.length}`, () => true],
    ['mine', 'Waiting for me', (v) => myStages.includes(v.status)],
    ['emergency', `Emergency ${shown.filter((v) => v.priority === 'Emergency' && !DONE.includes(v.status)).length}`, (v) => v.priority === 'Emergency' && !DONE.includes(v.status)],
    ['opd', `OPD ${shown.filter((v) => /opd|follow/i.test(v.visit_type || '')).length}`, (v) => /opd|follow/i.test(v.visit_type || '')],
    ['sha', `SHA ${shown.filter((v) => /sha/i.test(payer(v))).length}`, (v) => /sha/i.test(payer(v))],
    ['long', `Waiting over ${LONG} min`, (v) => !DONE.includes(v.status) && v.status !== 'Admitted' && waitMinutes(v, now) > LONG],
  ]
  const test = chips.find((c) => c[0] === chip)?.[2] || (() => true)
  const rows = useMemo(() => shown.filter(test).sort((a, b) =>
    (DONE.includes(a.status) - DONE.includes(b.status))
    || ((PRIORITY[a.priority] ?? 2) - (PRIORITY[b.priority] ?? 2))
    || (waitMinutes(b, now) - waitMinutes(a, now))), [shown, test, now]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(0) }, [chip, filterStatus, shown.length])
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const cur = Math.min(page, pages - 1)
  const slice = rows.slice(cur * PAGE, cur * PAGE + PAGE)
  const sel = picked ? visits.find((v) => v.id === picked) || null : null

  // With a patient open the list gives up width to the panel, and "With" moves under the stage so nothing is lost.
  const cols = sel ? [['Patient', '39%'], ['Stage', '14%'], ['Waiting', '11%'], ['Visit · payer', '13%'], ['Next step', '23%']] : [['Patient', '32%'], ['Stage', '13%'], ['Waiting', '12%'], ['Visit · payer', '13%'], ['With', '13%'], ['Next step', '17%']]
  const withWhom = (v) => (v.assigned_doctor_name ? `Dr. ${String(v.assigned_doctor_name).replace(/^dr\.?\s*/i, '')}` : QUEUE_NAME[v.status] || '—')
  const card = { background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, padding: '12px 14px', marginBottom: 12 }
  const chipStyle = (on) => ({ fontSize: 12.5, fontWeight: 600, padding: '5px 12px', borderRadius: 999, cursor: 'pointer', border: `1px solid ${on ? '#0F6E56' : '#D0D5DD'}`, background: on ? '#0F6E56' : '#fff', color: on ? '#fff' : '#344054' })
  return (
    <div data-queue-board="">
      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
          <b style={{ fontSize: 14, color: '#101828' }}>Today's patient flow</b>
          <span style={{ fontSize: 12, color: '#475467' }}>{visits.length} visits · {open.length} open · average wait {fmtWait(avgWait)}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 6 }}>
          {stats.map((x) => {
            const on = filterStatus === x.st
            const hot = bottleneck && bottleneck.st === x.st && x.longest > 0
            const sc = STEP_COLORS[x.st] || { color: '#344054' }
            return (
              <button key={x.st} type="button" aria-pressed={on} onClick={() => setFilterStatus(on ? 'All' : x.st)}
                style={{ textAlign: 'left', cursor: 'pointer', borderRadius: 10, padding: '7px 10px', fontFamily: 'inherit',
                  border: `1px solid ${on ? '#0F6E56' : hot ? '#F79009' : '#EAECF0'}`, background: on ? '#F0F7F4' : hot ? '#FFFAEB' : '#fff' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em' }}>{label(x.st)}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: x.n ? sc.color || '#101828' : '#98A2B3', lineHeight: 1.2 }}>{x.n}</div>
                <div style={{ fontSize: 11.5, color: x.emerg ? '#B42318' : hot ? '#B54708' : '#667085' }}>
                  {x.st === 'Completed' ? 'today' : x.emerg ? `${x.emerg} emergency` : x.n ? `longest ${fmtWait(x.longest)}` : 'none waiting'}
                </div>
              </button>
            )
          })}
        </div>
        {bottleneck && bottleneck.longest > 0 && <div style={{ fontSize: 12, color: '#B54708', marginTop: 8 }}>Bottleneck: <b>{label(bottleneck.st)}</b> holds {bottleneck.n} of {open.length} open; the longest has waited {fmtWait(bottleneck.longest)}.</div>}
      </div>

      {emergencies.length > 0 && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', background: '#FEF3F2', border: '1px solid #FECDCA', borderRadius: 12, padding: '9px 14px', marginBottom: 12 }}>
          <span style={{ fontWeight: 800, color: '#B42318' }}>{emergencies.length} emergenc{emergencies.length === 1 ? 'y' : 'ies'}</span>
          <span style={{ fontSize: 12.5, color: '#912018', flex: 1 }}>{emergencies.slice(0, 4).map((v) => `${v.patients?.full_name || 'Patient'} (${label(v.status)}, ${fmtWait(waitMinutes(v, now))})`).join(' · ')}</span>
          <button type="button" style={{ ...chipStyle(false), borderColor: '#B42318', color: '#B42318' }} onClick={() => setChip('emergency')}>Show emergencies</button>
        </div>
      )}

      <div role="group" aria-label="Queue filters" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 12, color: '#667085' }}>Show</span>
        {chips.map(([id, text]) => <button key={id} type="button" aria-pressed={chip === id} style={chipStyle(chip === id)} onClick={() => setChip(id)}>{text}</button>)}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: '#667085' }}>Emergencies first, then longest wait</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: sel ? 'minmax(0, 1fr) clamp(340px, 38%, 820px)' : '1fr', gap: 16, alignItems: 'start' }}>
      <div style={{ background: '#fff', border: '1px solid #EAECF0', borderRadius: 12, overflow: 'auto' }}>
        <table style={{ width: '100%', minWidth: sel ? 860 : 1100, tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ background: '#F9FAFB' }}>{cols.map(([h, width], i) => (
            <th key={h} style={{ width, textAlign: i === cols.length - 1 ? 'right' : 'left', padding: '9px 12px', fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em', borderBottom: '1px solid #EAECF0' }}>{h}</th>))}</tr></thead>
          <tbody>
            {slice.map((v) => {
              const p = v.patients || {}
              const m = waitMinutes(v, now)
              const done = DONE.includes(v.status)
              const sc = STEP_COLORS[v.status] || { bg: '#F2F4F7', color: '#344054' }
              const emerg = v.priority === 'Emergency' && !done
              const can = canStep(v.status)
              return (
                <tr key={v.id} aria-selected={picked === v.id} onClick={() => setPicked(picked === v.id ? null : v.id)} style={{ cursor: 'pointer', borderBottom: '1px solid #F2F4F7', background: picked === v.id ? '#F0F7F4' : emerg ? '#FFFBFA' : undefined, boxShadow: emerg ? 'inset 3px 0 0 #D92D20' : v.priority === 'Urgent' && !done ? 'inset 3px 0 0 #F79009' : undefined }}>
                  <td style={{ padding: '9px 12px' }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: '50%', background: '#E6F4EE', color: '#0F6E56', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 11.5, flexShrink: 0 }}>
                        {String(p.full_name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
                      <div style={{ minWidth: 0 }}>
                        <div><b style={{ color: '#101828' }}>{p.full_name || 'Patient'}</b> <span style={{ color: '#475467', fontSize: 12 }}>· {[p.age && `${p.age}`, p.gender?.[0]].filter(Boolean).join(' ')}</span></div>
                        {v.chief_complaint && <div style={{ fontSize: 12, color: '#475467', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={v.chief_complaint}>{v.chief_complaint}</div>}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{rowWarnings(p).map(([t, c]) => <span key={t} style={{ fontSize: 11.5, fontWeight: 700, color: c }}>{t}</span>)}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '9px 12px' }}><span style={{ fontSize: 11.5, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: sc.bg, color: sc.color, whiteSpace: 'nowrap' }}>{label(v.status)}</span>{sel && <div style={{ fontSize: 12, color: '#667085', marginTop: 3 }}>{withWhom(v)}</div>}</td>
                  <td style={{ padding: '9px 12px', whiteSpace: 'nowrap', fontWeight: 700, color: done ? '#98A2B3' : m > LONG ? '#B42318' : '#101828' }}>{done ? '—' : fmtWait(m)}</td>
                  <td style={{ padding: '9px 12px', fontSize: 12, color: '#344054' }}>{[...new Set([v.visit_type, v.priority !== 'Normal' && v.priority].filter(Boolean))].join(' · ')}<div style={{ color: '#667085' }}>{payer(v).replace(' (Social Health Authority)', '')}</div></td>
                  {!sel && <td style={{ padding: '9px 12px', fontSize: 12, color: '#344054' }}>{withWhom(v)}</td>}
                  <td style={{ padding: '9px 12px', textAlign: 'right', whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                    {canChronic && hasChronic(p) && <button type="button" onClick={() => onChronic(p, v)} style={{ fontSize: 12, padding: '5px 8px', marginRight: 6, border: 'none', background: 'none', color: '#175CD3', cursor: 'pointer', fontWeight: 600 }}>Chronic</button>}
                    {stepLabel(v.status) && (can
                      ? <button type="button" onClick={() => onStep(v)} style={{ fontSize: 12.5, fontWeight: 700, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', border: '1px solid #0F6E56', background: emerg ? '#0F6E56' : '#fff', color: emerg ? '#fff' : '#0F6E56' }}>{stepLabel(v.status)}</button>
                      : <span style={{ fontSize: 12, color: '#98A2B3' }}>{QUEUE_NAME[v.status] || ''}</span>)}
                    {!stepLabel(v.status) && <button type="button" onClick={() => onOpen(v)} style={{ fontSize: 12.5, padding: '6px 14px', borderRadius: 8, cursor: 'pointer', border: '1px solid #D0D5DD', background: '#fff', color: '#344054' }}>View</button>}
                  </td>
                </tr>
              )
            })}
            {!slice.length && <tr><td colSpan={cols.length} style={{ padding: 22, textAlign: 'center', color: '#667085' }}>No patients match this filter.</td></tr>}
          </tbody>
        </table>
        {rows.length > PAGE && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', padding: '8px 12px', borderTop: '1px solid #EAECF0', fontSize: 12.5 }}>
            <span style={{ color: '#475467' }}>{cur * PAGE + 1}–{Math.min(rows.length, (cur + 1) * PAGE)} of {rows.length}</span>
            <button type="button" disabled={cur === 0} onClick={() => setPage(cur - 1)} style={{ ...chipStyle(false), opacity: cur === 0 ? 0.5 : 1 }}>‹ Previous</button>
            <span style={{ color: '#475467' }}>Page {cur + 1} of {pages}</span>
            <button type="button" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} style={{ ...chipStyle(false), opacity: cur >= pages - 1 ? 0.5 : 1 }}>Next ›</button>
          </div>
        )}
      </div>
      {sel && <QueuePanel visit={sel} hospitalId={hospitalId} warnings={rowWarnings(sel.patients || {})} waitText={DONE.includes(sel.status) ? '' : fmtWait(waitMinutes(sel, now))}
        stageLabel={sel.assigned_doctor_name && sel.status === 'Doctor' ? 'Dr. ' + String(sel.assigned_doctor_name).replace(/^dr\.?\s*/i, '') : label(sel.status)} payer={payer(sel).replace(' (Social Health Authority)', '')}
        stepLabel={stepLabel} canStep={canStep} onStep={onStep} onOpen={onOpen} onChronic={onChronic} canChronic={canChronic} hasChronic={hasChronic} onClose={() => setPicked(null)} />}
      </div>
    </div>
  )
}
