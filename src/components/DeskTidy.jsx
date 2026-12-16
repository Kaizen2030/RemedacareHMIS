// Computer screens: number boxes stay small instead of stretching across a wide monitor. Any row made only of number
// tiles gets data-tiles; the sizes are in RESPONSIVE_CSS (App.jsx), so each screen's own code stays as it is.
import { useEffect } from 'react'

const numberIn = (el) => {
  if (el.querySelector('input, select, textarea, table, img')) return null
  const text = (el.textContent || '').trim()
  if (!text || text.length > 90) return null
  return Array.from(el.querySelectorAll('*')).find((child) => child.children.length === 0 && /\d/.test(child.textContent || '') && (child.hasAttribute('data-tile-num') || parseFloat(getComputedStyle(child).fontSize) >= 17)) || null
}

export function markTiles(root) {
  root.querySelectorAll('div, section').forEach((el) => {
    if (el.closest('table, [role="tablist"], [role="dialog"], .rc-topbar')) return
    const kids = Array.from(el.children)
    if (kids.length < 3 || kids.length > 14) return
    const style = getComputedStyle(el)
    if (style.display !== 'grid' && !(style.display === 'flex' && style.flexDirection === 'row')) return
    const numbers = kids.map(numberIn)
    if (numbers.some((n) => !n)) return
    el.setAttribute('data-tiles', style.display)
    numbers.forEach((n) => n.setAttribute('data-tile-num', ''))
  })
}

export default function DeskTidy({ active, rootSelector = '.rc-main' }) {
  useEffect(() => {
    if (!active) return undefined
    const root = document.querySelector(rootSelector)
    if (!root) return undefined
    let timer = 0
    const run = () => { timer = 0; markTiles(root) }
    const queue = () => { if (!timer) timer = window.setTimeout(run, 60) }
    run()
    const watcher = new MutationObserver(queue)
    watcher.observe(root, { childList: true, subtree: true, characterData: true })
    return () => { watcher.disconnect(); window.clearTimeout(timer) }
  }, [active, rootSelector])
  return null
}
