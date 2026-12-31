// The main menu's frame. Works like the RemedacarePOS menu on computers:
// Auto-hide (default): the menu folds into a thin strip with a tab, so screens get the full width. Hovering the strip
// or clicking the tab slides it out and moves the screen over (nothing is covered); moving onto the screen slides it away. It stays open while someone
// types in "Find a screen". The pin keeps it open instead; each computer remembers the choice.
// Phones and tablets (narrow): a drawer opened from the top bar; App.jsx owns that state (drawerOpen).
// It keeps its own open/closed state so that moving the mouse does not redraw the whole screen.
import { useEffect, useRef, useState } from 'react'

const MODE_KEY = 'remedacare_menu_mode'
const HIDE_DELAY_MS = 250

function readMode() {
  try { return window.localStorage.getItem(MODE_KEY) === 'pinned' ? 'pinned' : 'auto' } catch { return 'auto' }
}

const CSS = `
.rc-rail { position: relative; flex-shrink: 0; display: flex; }
.rc-rail-auto { width: 12px; background: #075A44; z-index: 900; transition: width .18s ease; }
/* open: the menu takes its own room and the screen moves over, never covered */
.rc-rail-auto.rc-rail-open { width: 252px; }
.rc-rail-auto .rc-sidebar { position: absolute; top: 0; bottom: 0; left: 0; transform: translateX(-105%); visibility: hidden;
  transition: transform .18s ease, visibility 0s linear .18s; }
.rc-rail-auto.rc-rail-open .rc-sidebar { transform: none; visibility: visible; transition: transform .18s ease; }
.rc-rail-tab { position: absolute; top: 10px; left: 12px; width: 32px; height: 34px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 0 10px 10px 0; background: #075A44; color: #fff; cursor: pointer; }
.rc-rail-auto ~ .rc-main .rc-topbar { padding-left: 50px !important; }
.rc-menu-pin { flex-shrink: 0; width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center; margin-left: auto;
  border: 1px solid #9FE1CB; border-radius: 8px; background: transparent; color: #fff; cursor: pointer; }
.rc-menu-pin[aria-pressed="true"] { background: #fff; color: #075A44; }
@media (prefers-reduced-motion: reduce) { .rc-rail-auto, .rc-rail-auto .rc-sidebar, .rc-rail-auto.rc-rail-open .rc-sidebar { transition: none; } }
@media print { .rc-rail { display: none !important; } }
`

const Svg = ({ d }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)

/** header: the logo row; the pin is added at its end. */
export default function SideMenu({ narrow, drawerOpen, style, headerStyle, header, children }) {
  const [mode, setMode] = useState(readMode)
  const [open, setOpen] = useState(false)
  const timer = useRef(null)
  const rail = useRef(null)
  const auto = !narrow && mode === 'auto'

  useEffect(() => () => window.clearTimeout(timer.current), [])
  // Touch screens have no "mouse leaves": a tap on the screen, or Escape, puts the menu away.
  useEffect(() => {
    if (!auto || !open) return undefined
    const away = (e) => { if (!rail.current?.contains(e.target)) setOpen(false) }
    const esc = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [auto, open])

  const show = () => { window.clearTimeout(timer.current); setOpen(true) }
  const hideSoon = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const active = document.activeElement
      if (rail.current?.contains(active) && active?.tagName === 'INPUT') return
      setOpen(false)
    }, HIDE_DELAY_MS)
  }
  const togglePin = () => {
    const next = auto ? 'pinned' : 'auto'
    try { window.localStorage.setItem(MODE_KEY, next) } catch { /* still switches for now */ }
    setMode(next)
    setOpen(false)
  }

  return (
    <>
      <style>{CSS}</style>
      <div ref={rail} className={auto ? `rc-rail rc-rail-auto${open ? ' rc-rail-open' : ''}` : 'rc-rail'} data-testid="menu-rail"
        onMouseEnter={auto ? show : undefined} onMouseLeave={auto ? hideSoon : undefined}
        onBlur={auto ? (e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) hideSoon() } : undefined}>
        {auto && !open && (
          <button type="button" className="rc-rail-tab" onClick={show} aria-label="Show menu" aria-expanded="false" aria-controls="rc-sidebar" title="Menu"><Svg d="M4 6h16 M4 12h16 M4 18h16" /></button>
        )}
        <aside id="rc-sidebar" className={`rc-sidebar${drawerOpen ? ' open' : ''}`} style={style} aria-label="Main menu">
          <div style={headerStyle}>
            {header}
            {!narrow && (
              <button type="button" className="rc-menu-pin" onClick={togglePin} aria-pressed={!auto} aria-label={auto ? 'Keep menu open' : 'Auto-hide menu'}
                title={auto ? 'Keep the menu open' : 'Hide the menu when you move onto the screen'}><Svg d="M9 4h6l-1 6 3 3H7l3-3z M12 13v7" /></button>
            )}
          </div>
          {children}
        </aside>
      </div>
    </>
  )
}
