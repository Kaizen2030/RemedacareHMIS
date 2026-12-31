// Lab results for the patient in this bed: what is still waiting and every report for this stay, newest first.
// Same reports the doctor sees in Consultation -> Lab results.
import { useEffect, useState } from 'react'
import supabase from '../../supabase'
import LabReportCard from '../../components/LabReportCard'

export default function WardLabs({ visitId, hospitalId }) {
  const [labs, setLabs] = useState(undefined)
  useEffect(() => {
    if (!visitId) return undefined
    let live = true
    void supabase.from('lab_tests').select('*').eq('visit_id', visitId).order('ordered_at', { ascending: false })
      .then(({ data }) => { if (live) setLabs((data || []).filter((l) => !hospitalId || !l.hospital_id || l.hospital_id === hospitalId)) })
    return () => { live = false }
  }, [visitId, hospitalId])
  if (labs === undefined) return <div style={{ color: '#667085', fontSize: 12 }} role="status">Loading lab results…</div>
  if (!labs.length) return <div style={{ color: '#667085', fontSize: 12 }}>No lab tests ordered for this stay.</div>
  const waiting = labs.filter((l) => ['Pending', 'In Progress'].includes(l.status)).length
  const critical = labs.filter((l) => l.status === 'Critical').length
  return (
    <section aria-label="Lab results">
      <div style={{ fontSize: 12, color: '#475467', marginBottom: 8 }}>
        {labs.length} tests · {waiting ? `${waiting} waiting` : 'all reported'}{critical ? ` · ${critical} critical` : ''}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>{labs.map((lab) => <LabReportCard key={lab.id} lab={lab} />)}</div>
    </section>
  )
}
