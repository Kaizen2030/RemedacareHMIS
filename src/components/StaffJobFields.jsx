// Where a person works and what they do, the same in Settings → Staff and HR → Add staff:
// department → its sections (Pharmacy: outpatient, inpatient, oncology…), job title (the department's professions first,
// interns included), level, speciality for that profession, and the access role the title suggests.
import { useId } from 'react'
import JobTitlePicker from './JobTitlePicker'
import { CATALOGUE_DEPARTMENTS, SPECIALITIES, STAFF_LEVELS, cadresFor, jobTitleInfo, sectionsFor } from '../data/hospitalWorkforce'

const levelFromTitle = (t) => {
  const s = String(t || '').toLowerCase()
  if (/\bintern\b/.test(s)) return 'Intern'
  if (/student|clerkship|attachment/.test(s)) return 'Student / attachment'
  if (/locum/.test(s)) return 'Locum'
  if (/consultant|specialist/.test(s)) return 'Consultant / specialist'
  if (/chief|head|director|manager|matron|in-charge/.test(s)) return 'Chief / head'
  if (/principal/.test(s)) return 'Principal'
  if (/senior/.test(s)) return 'Senior'
  return ''
}

/**
 * value: { department, section, job_title, staff_level, speciality, role }; onChange(patch).
 * departments: [{ name, sections? }] set up in this hospital. roles: access roles to offer (omit to hide Access).
 */
export default function StaffJobFields({ value, onChange, departments = [], inputStyle, labelStyle, roles, roleHints = {}, required = {} }) {
  const id = useId()
  const own = departments.find((d) => d.name === value.department)
  const sections = sectionsFor(value.department, own?.sections)
  const cadre = jobTitleInfo(value.job_title)?.cadre
  const specialities = SPECIALITIES[cadre] || SPECIALITIES[cadresFor(value.department)[0]] || []
  const groups = [...new Set(CATALOGUE_DEPARTMENTS.map((d) => d.group))]
  const L = (htmlFor, text) => <label htmlFor={htmlFor} style={labelStyle}>{text}{required[htmlFor.split('-').pop()] ? ' *' : ''}</label>
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px 14px', marginBottom: 10 }
  return (
    <div style={grid}>
      <div>{L(`${id}-department`, 'Department')}
        <select id={`${id}-department`} style={inputStyle} value={value.department || ''} onChange={(e) => onChange({ department: e.target.value, section: '' })}>
          <option value="">—</option>
          {departments.length > 0 && <optgroup label="This hospital">{departments.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}</optgroup>}
          {groups.map((g) => {
            const list = CATALOGUE_DEPARTMENTS.filter((d) => d.group === g && !departments.some((x) => x.name.toLowerCase() === d.name.toLowerCase()))
            return list.length ? <optgroup key={g} label={g}>{list.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}</optgroup> : null
          })}
          {value.department && !departments.some((d) => d.name === value.department) && !CATALOGUE_DEPARTMENTS.some((d) => d.name === value.department) && <option value={value.department}>{value.department}</option>}
        </select>
      </div>
      <div>{L(`${id}-section`, 'Section / unit')}
        <input id={`${id}-section`} list={`${id}-sections`} style={inputStyle} value={value.section || ''} placeholder={sections.length ? `e.g. ${sections[0]}` : 'Whole department'}
          onChange={(e) => onChange({ section: e.target.value })} />
        <datalist id={`${id}-sections`}>{sections.map((s) => <option key={s} value={s} />)}</datalist>
        {sections.length > 0 && !value.section && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5 }}>
            {sections.slice(0, 14).map((s) => (
              <button key={s} type="button" onClick={() => onChange({ section: s })}
                style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, border: '1px solid #D0D5DD', background: 'transparent', color: '#344054', cursor: 'pointer' }}>{s}</button>
            ))}
          </div>
        )}
      </div>
      <div>{L(`${id}-job_title`, 'Job title')}
        <JobTitlePicker id={`${id}-job_title`} inputStyle={inputStyle} value={value.job_title} prefer={cadresFor(value.department)}
          onChange={(title, info) => onChange({ job_title: title, ...(info && roles ? { role: info.access } : {}), ...(levelFromTitle(title) ? { staff_level: levelFromTitle(title) } : {}) })} />
      </div>
      <div>{L(`${id}-staff_level`, 'Level')}
        <select id={`${id}-staff_level`} style={inputStyle} value={value.staff_level || ''} onChange={(e) => onChange({ staff_level: e.target.value })}>
          <option value="">—</option>
          {STAFF_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </div>
      <div>{L(`${id}-speciality`, 'Speciality')}
        <input id={`${id}-speciality`} list={`${id}-specs`} style={inputStyle} value={value.speciality || ''} placeholder={specialities[0] ? `e.g. ${specialities[0]}` : 'Optional'}
          onChange={(e) => onChange({ speciality: e.target.value })} />
        <datalist id={`${id}-specs`}>{specialities.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      {roles && <div>{L(`${id}-role`, 'Access')}
        <select id={`${id}-role`} aria-label="Access role" style={inputStyle} value={value.role || ''} onChange={(e) => onChange({ role: e.target.value })}>
          {[...roles, ...(value.role && !roles.includes(value.role) ? [value.role] : [])].map((r) => <option key={r} value={r}>{r}{roleHints[r] ? ` — ${roleHints[r]}` : ''}</option>)}
        </select>
      </div>}
    </div>
  )
}
