// One lab test as a box: name, status, and when done every measurement with its result, normal range and flag.
import { isOpenTest, resultRows } from '../utils/labPatients'

const FLAG = { low: ['Low', '#B54708', '#FFFAEB'], high: ['High', '#B54708', '#FFFAEB'], critical: ['Critical', '#B42318', '#FEF3F2'], abnormal: ['Abnormal', '#B54708', '#FFFAEB'], normal: ['Normal', '#027A48', '#ECFDF3'] }
const Tag = ({ bg = '#F2F4F7', color = '#344054', children }) => <span style={{ background: bg, color, padding: '2px 8px', borderRadius: 99, fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>
const th = { textAlign: 'left', padding: '6px 14px', fontSize: 11, fontWeight: 700, color: '#475467', textTransform: 'uppercase', letterSpacing: '.03em' }
const td = { padding: '7px 14px', fontSize: 13, color: '#344054', verticalAlign: 'top', overflowWrap: 'anywhere', borderTop: '1px solid #F2F4F7' }
const when = (x) => (x ? new Date(x).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

export default function LabReportCard({ lab }) {
  const pending = isOpenTest(lab)
  const cancelled = lab.status === 'Cancelled'
  const all = resultRows(lab)
  const rows = all.filter((r) => r.value || all.length === 1)
  const single = all.length === 1
  const extra = [single && lab.result_value && lab.result_text && lab.result_text !== lab.result_value && lab.result_text, lab.result_notes].filter(Boolean).join('\n')
  const status = pending ? (lab.status === 'In Progress' ? 'In progress' : 'Waiting for result') : lab.status
  return (
    <article data-lab-report={lab.id} aria-label={lab.test_type || 'Lab test'} style={{ background: '#fff', border: '1px solid #E4E7EC', borderRadius: 12, boxShadow: '0 1px 3px rgba(16,24,40,.08)', marginBottom: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '12px 14px 8px' }}>
        <b style={{ fontSize: 13.5, color: '#101828' }}>{!pending && !cancelled && <span aria-hidden="true" style={{ color: '#027A48' }}>✓ </span>}{lab.test_type || 'Lab test'}</b>
        <Tag bg={pending ? '#FFFAEB' : cancelled ? '#F2F4F7' : '#ECFDF3'} color={pending ? '#B54708' : cancelled ? '#475467' : '#027A48'}>{status}</Tag>
        {lab.priority && lab.priority !== 'Routine' && pending && <Tag>{lab.priority}</Tag>}
        <span style={{ marginLeft: 'auto', fontSize: 11.5, color: '#667085' }}>{pending ? `Ordered ${when(lab.ordered_at)}` : when(lab.resulted_at || lab.updated_at || lab.ordered_at)}</span>
      </div>
      {pending || cancelled ? (
        <div style={{ padding: '0 14px 12px', fontSize: 12.5, color: '#475467' }}>{cancelled ? 'Cancelled' : single && all[0].range ? `Normal: ${all[0].range}` : 'No result yet'}</div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <thead><tr>{[['Test', '28%'], ['Result', '26%'], ['Normal range', '30%'], ['Flag', '16%']].map(([h, width]) => <th key={h} style={{ ...th, width }}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.label || i}>
                <td style={td}>{r.label || 'Result'}</td>
                <td style={{ ...td, whiteSpace: 'pre-wrap', fontWeight: 700, color: r.flag && r.flag !== 'normal' ? FLAG[r.flag][1] : '#101828' }}>{r.value ? `${r.value}${r.unit ? ` ${r.unit}` : ''}` : '—'}</td>
                <td style={{ ...td, color: '#475467' }}>{r.range || 'Not set'}{r.usual && r.range && <span style={{ color: '#667085', fontSize: 11.5 }}> (usual)</span>}</td>
                <td style={td}>{r.value && r.flag ? <Tag bg={FLAG[r.flag][2]} color={FLAG[r.flag][1]}>{FLAG[r.flag][0]}</Tag> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!pending && extra && <div style={{ margin: '4px 14px 12px', padding: '8px 10px', background: '#F9FAFB', borderRadius: 8, fontSize: 12.5, color: '#344054', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{extra}</div>}
      {!pending && lab.performed_by && <div style={{ padding: '0 14px 10px', fontSize: 11.5, color: '#667085' }}>By {lab.performed_by}</div>}
    </article>
  )
}
