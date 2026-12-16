// The pack photo from Drug Inventory, shown wherever a prescription is written, checked or changed. A drug with no photo
// gets a small drawing of its form (tablet, syrup, injection…). Tap a photo to see it large and compare it with the pack.
// Pass only the exact stock item: never a guess between strengths, because a wrong photo is worse than none.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { colors as C } from '../theme'

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }
const DRAWINGS = {
  tablet: <><rect x="3.5" y="8" width="17" height="8" rx="4" transform="rotate(-35 12 12)" /><path d="M9.7 8.7l4.6 6.6" /></>,
  liquid: <><path d="M9.5 3h5M10 3v3.5L8 9v10.5A1.5 1.5 0 009.5 21h5a1.5 1.5 0 001.5-1.5V9l-2-2.5V3" /><path d="M8 12.5h8M8 17h8" /></>,
  injection: <><path d="M17 3l4 4M19 5l-3 3M8.5 9.5l6 6M14 6l4 4-8 8H6v-4zM6 18l-3 3" /></>,
  cream: <><path d="M7 4h10l-1.5 13h-7zM9 17h6v4H9z" /><path d="M8 8h8" /></>,
  inhaler: <><path d="M8 3h6v8H8zM8 11h6v2l5 3v4h-8a3 3 0 01-3-3z" /></>,
  drops: <path d="M12 3.5c3.5 4.2 5.5 7 5.5 10a5.5 5.5 0 01-11 0c0-3 2-5.8 5.5-10z" />,
}

export function drugForm(item, name = '') {
  const text = `${item?.dosage_form || ''} ${item?.drug_name || name || ''}`.toLowerCase()
  if (/inhal|nebul|puff/.test(text)) return 'inhaler'
  if (/\bdrops?\b/.test(text)) return 'drops'
  if (/inject|\binj\b|\bvials?\b|\bamps?\b|ampoule|infusion|\biv\b/.test(text)) return 'injection'
  if (/cream|ointment|\bgel\b|lotion/.test(text)) return 'cream'
  if (/syrup|susp|solution|elixir|liquid|\bsyr\b/.test(text)) return 'liquid'
  return 'tablet'
}

function PhotoViewer({ src, name, note, onClose }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Photo of ${name}`} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(15, 23, 42, .6)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div onClick={(event) => event.stopPropagation()} style={{ background: C.surface, color: C.text, borderRadius: 14, padding: 14, width: 'min(380px, 100%)' }}>
        <img src={src} alt={`${name} pack`} style={{ width: '100%', maxHeight: '55vh', objectFit: 'contain', background: '#fff', borderRadius: 10, display: 'block' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 14, overflowWrap: 'anywhere' }}>{name}</div>
            {note && <div style={{ fontSize: 12, color: C.sub }}>{note}</div>}
          </div>
          <button type="button" autoFocus onClick={onClose} style={{ border: `1px solid ${C.border}`, background: C.surface, color: C.text, borderRadius: 8, padding: '7px 12px', fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>Close</button>
        </div>
      </div>
    </div>, document.body)
}

export default function DrugPhoto({ item = null, name = '', size = 52, zoom = true, style }) {
  const [open, setOpen] = useState(false)
  const [broken, setBroken] = useState('')
  const src = item?.image_url && item.image_url !== broken ? item.image_url : ''
  const label = item?.drug_name || name
  const box = { width: size, height: size, flexShrink: 0, boxSizing: 'border-box', borderRadius: Math.round(size / 5), border: `1px solid ${C.border}`, background: src ? '#fff' : C.primaryL, color: C.primary, display: 'grid', placeItems: 'center', overflow: 'hidden', padding: 0, ...style }
  if (!src) return <span aria-hidden="true" data-drug-form={drugForm(item, name)} style={box}><svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" {...line}>{DRAWINGS[drugForm(item, name)]}</svg></span>
  const picture = <img src={src} alt={zoom ? '' : `${label} pack`} loading="lazy" onError={() => setBroken(src)} style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
  if (!zoom) return <span style={box}>{picture}</span>
  return (
    <>
      <button type="button" aria-label={`Enlarge photo of ${label}`} onClick={(event) => { event.stopPropagation(); setOpen(true) }} style={{ ...box, cursor: 'zoom-in' }}>{picture}</button>
      {open && <PhotoViewer src={src} name={label} note={[item.generic_name, item.strength, item.dosage_form].filter(Boolean).join(' · ')} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Overlapping packs, for a list row: what this patient is waiting for at a glance. */
export function DrugPhotoStack({ drugs = [], size = 30, max = 4 }) {
  const extra = drugs.length - max
  return (
    <span role="img" aria-label={drugs.map((d) => d.name).join(', ')} title={drugs.map((d) => d.name).join('\n')} style={{ display: 'inline-flex', alignItems: 'center' }}>
      {drugs.slice(0, max).map((d, i) => (
        <DrugPhoto key={d.id} item={d.item} name={d.name} size={size} zoom={false} style={{ marginLeft: i ? -8 : 0, borderRadius: '50%', boxShadow: `0 0 0 2px ${C.surface}` }} />
      ))}
      {extra > 0 && <span style={{ marginLeft: 5, fontSize: 11.5, fontWeight: 700, color: C.sub }}>+{extra}</span>}
    </span>
  )
}
