// Computer screens: a row of number boxes becomes one thin strip with lines between the numbers. Any row made only of
// number tiles gets data-tiles and its column count; the look are in RESPONSIVE_CSS (App.jsx), so each screen's own code stays as it is.
import { useEffect } from 'react'

const numberIn = (el) => {
  if (el.querySelector('input, select, textarea, table, img')) return null
  const text = (el.textContent || '').trim()
  if (!text || text.length > 90) return null
  return Array.from(el.querySelectorAll('*')).find((child) => child.children.length === 0 && /\d/.test(child.textContent || '') && (child.hasAttribute('data-tile-num') || parseFloat(getComputedStyle(child).fontSize) >= (el.tagName !== 'BUTTON' && parseFloat(getComputedStyle(el).borderTopWidth) > 0 ? 14.5 : 17))) || null
}

// Full rows: 12 numbers sit 6 + 6, never 8 + 4
export const stripColumns = (count, width) => Math.ceil(count / Math.ceil(count / Math.min(9, Math.max(1, Math.floor(width / 118)))))
const insideBox = (box) => {
  if (!box || box.classList.contains('rc-main')) return false
  const look = getComputedStyle(box)
  return parseFloat(look.borderLeftWidth) > 0 || (parseFloat(look.borderRadius) > 0 && look.backgroundColor === 'rgb(255, 255, 255)')
}
const lineOf = (el) => getComputedStyle(el).borderTopColor

// White boxes with rounded corners are lifted off the page; a box inside a lifted box stays flat.
const WHITE = /background(-color)?:\s*(var\(--color-(surface|card|panel|white)\b|rgb\(255, 255, 255\)|white|#fff\b|#ffffff\b)/i
function raiseBoxes(root) {
  root.querySelectorAll('[style*="border-radius"]').forEach((el) => {
    if (!/^(DIV|SECTION|ARTICLE|ASIDE|FORM)$/.test(el.tagName)) return
    const lift = WHITE.test(el.getAttribute('style') || '') && parseFloat(el.style.borderRadius) >= 8 && parseFloat(el.style.borderRadius) <= 24 && !el.style.position
      && !el.closest('[role="dialog"], [role="menu"], [role="listbox"], .rc-topbar, table, [data-tiles]') && !el.parentElement?.closest('[data-raised]') && !fixedAbove(el)
    if (lift !== el.hasAttribute('data-raised')) { if (lift) el.setAttribute('data-raised', ''); else el.removeAttribute('data-raised') }
  })
}
// Pop-ups keep their own shadow
const fixedAbove = (el) => { for (let node = el.parentElement; node && !node.classList.contains('rc-main'); node = node.parentElement) if (node.style.position === 'fixed') return true; return false }

export function markTiles(root) {
  root.querySelectorAll('div, section').forEach((el) => {
    if (el.closest('table, [role="tablist"], [role="dialog"], .rc-topbar')) return
    const kids = Array.from(el.children)
    if (kids.length < 3 || kids.length > 14) return
    const style = getComputedStyle(el)
    if (style.display !== 'grid' && !(style.display === 'flex' && style.flexDirection === 'row')) return
    const numbers = kids.map(numberIn)
    if (numbers.some((n) => !n)) return
    const set = (node, name, value) => { if (node.getAttribute(name) !== value) node.setAttribute(name, value) }
    if (!el.hasAttribute('data-tiles')) {
      // Tiles that are buttons: the chosen one has its own border colour, kept as a line under it
      const tops = kids.map(lineOf)
      kids.forEach((kid, i) => { if (kid.tagName === 'BUTTON' && tops.filter((t) => t === tops[i]).length === 1) set(kid, 'data-tile-on', '') })
      // Already inside a white box: no second box around the numbers
      if ((kids.length > 6 && insideBox(el)) || insideBox(el.parentElement) || insideBox(el.parentElement?.parentElement)) set(el, 'data-tiles-in', '')
    }
    set(el, 'data-tiles', kids.length > 6 ? 'cards' : 'strip')
    const columns = String(stripColumns(kids.length, el.clientWidth || 1100))
    if (el.style.getPropertyValue('--tile-cols') !== columns) el.style.setProperty('--tile-cols', columns)
    numbers.forEach((n) => set(n, 'data-tile-num', ''))
    // Label, number, note: the note sits beside the number
    kids.forEach((kid, i) => { if (kid.children.length === 3 && kid.children[1] === numbers[i]) set(kid, 'data-tile-line', '') })
  })
  raiseBoxes(root)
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
    window.addEventListener('resize', queue)
    watcher.observe(root, { childList: true, subtree: true, characterData: true })
    return () => { window.removeEventListener('resize', queue); watcher.disconnect(); window.clearTimeout(timer) }
  }, [active, rootSelector])
  return null
}
