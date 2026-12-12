// Phone only, for every screen at once:
//   * a row of tabs (role="tablist") becomes one dropdown: tap, pick, done. Picking clicks the real tab, so each
//     screen keeps working exactly as before; the dropdown follows whichever tab is selected.
//   * the screen's own big heading is hidden when it repeats the title already shown in the top bar.
//   * a row that would stick out past the screen edge wraps instead of sliding sideways; number tiles that would
//     each take a whole row sit two to a row.
//   * long intro sentences at the top are hidden; short count lines ("0 total · 0 pending") sit in a small box.
//   * three or more filter dropdowns fold behind one "Filters" button; a row of three or more action buttons keeps
//     its main button and folds the rest into one "More" dropdown.
import { useEffect } from 'react'

const norm = text => String(text || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9 ]+/g, ' ').trim()
const firstWord = text => norm(text).split(/\s+/)[0]?.replace(/s$/, '') || ''

function tabLabel(tab) {
  if (tab.getAttribute('aria-label')) return tab.getAttribute('aria-label').trim()
  // A tile button ("All" over "0") reads "All · 0", not "All0".
  const leaves = Array.from(tab.querySelectorAll('*')).filter(el => !el.children.length && (el.textContent || '').trim())
  const parts = leaves.length > 1 ? leaves.map(el => el.textContent) : [tab.textContent || '']
  return parts.map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ')
}

// tabs: the buttons in order; activeIndex: which one is on (-1 if unknown).
function syncPicker(list, tabs = Array.from(list.querySelectorAll('[role="tab"]')).filter(tab => tab.closest('[role="tablist"]') === list), activeIndex = null) {
  let picker = list.previousElementSibling
  if (!picker || !picker.classList?.contains('rc-tab-picker')) {
    if (tabs.length < 3) return
    picker = document.createElement('div')
    picker.className = 'rc-tab-picker'
    const select = document.createElement('select')
    select.setAttribute('aria-label', list.getAttribute('aria-label') || 'Section')
    select.addEventListener('change', () => { const tab = picker.__tabs?.[Number(select.value)]; tab?.click() })
    picker.appendChild(select)
    list.parentNode.insertBefore(picker, list)
  }
  const select = picker.firstChild
  picker.__tabs = tabs
  picker.__list = list
  const labels = tabs.map(tabLabel)
  if (select.__labels !== labels.join('\u0001')) {
    select.textContent = ''
    labels.forEach((label, index) => { const option = document.createElement('option'); option.value = String(index); option.textContent = label; select.appendChild(option) })
    select.__labels = labels.join('\u0001')
  }
  const active = activeIndex ?? tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true')
  if (active >= 0 && select.value !== String(active)) select.value = String(active)
  list.setAttribute('data-phone-picked', '')
}

const ACTION = /^(\+|export|import|new|add|refresh|print|save|log|submit|select|seed|download|upload|open|cash|send|book|enrol|start|register|admit|find|scan|create|record|generate|run|sync|pay|clear|reset|manual|upload)/i
const buttonText = el => (el.textContent || '').replace(/\s+/g, ' ').replace(/^[^a-z0-9+]+/i, '').trim()
const isAction = el => ACTION.test(buttonText(el))
const looks = el => { const st = getComputedStyle(el); return [st.backgroundColor, st.borderBottomColor, st.color].join('|') }
const visibleKids = el => Array.from(el.children).filter(child => !child.classList.contains('rc-tab-picker') && !child.classList.contains('rc-more') && getComputedStyle(child).display !== 'none')
const skipBox = el => el.getAttribute('role') === 'tablist' || el.closest('[role="tablist"], .rc-topbar, table, [role="dialog"], form, [data-phone-keep]')

// A row of 3 or more plain buttons (no "Add", "Export"…) where exactly one looks different: the screen's own tabs.
function buttonGroups(root) {
  root.querySelectorAll('div').forEach(el => {
    if (skipBox(el) || el.hasAttribute('data-phone-actions')) return
    const kids = Array.from(el.children).filter(child => !child.classList.contains('rc-tab-picker'))
    if (kids.length < 3 || !kids.every(child => child.tagName === 'BUTTON' && buttonText(child).length <= 34)) return
    if (kids.some(isAction)) return
    const marks = kids.map(looks)
    const counts = marks.reduce((map, mark) => map.set(mark, (map.get(mark) || 0) + 1), new Map())
    const odd = marks.map((mark, index) => (counts.get(mark) === 1 ? index : -1)).filter(index => index >= 0)
    if (odd.length !== 1 || counts.size !== 2) return
    syncPicker(el, kids, odd[0])
  })
}

// A row of 3 or more action buttons: the filled one stays, the rest go into a "More" dropdown.
function actionRows(root) {
  root.querySelectorAll('div').forEach(el => {
    if (skipBox(el) || el.hasAttribute('data-phone-picked')) return
    const kids = Array.from(el.children).filter(child => !child.classList.contains('rc-more') && (child.hasAttribute('data-phone-folded') || getComputedStyle(child).display !== 'none'))
    const buttons = kids.filter(child => child.tagName === 'BUTTON')
    if (buttons.length < 3 || buttons.length !== kids.length || buttons.filter(isAction).length < 2) return
    const filled = buttons.filter(button => { const back = getComputedStyle(button).backgroundColor; return back !== 'rgba(0, 0, 0, 0)' && !/^rgb\(25[0-5], 25[0-5], 25[0-5]\)$/.test(back) })
    const keep = filled.length === 1 ? filled[0] : buttons[buttons.length - 1]
    const folded = buttons.filter(button => button !== keep)
    let more = el.querySelector(':scope > .rc-more')
    if (!more) {
      more = document.createElement('select')
      more.className = 'rc-more'
      more.setAttribute('aria-label', 'More actions')
      more.addEventListener('change', () => { const button = more.__buttons?.[Number(more.value)]; more.value = ''; button?.click() })
      el.insertBefore(more, el.firstChild)
    }
    more.__buttons = folded
    const sig = folded.map(button => buttonText(button) + (button.disabled ? '\u0002' : '')).join('\u0001')
    if (more.__sig !== sig) {
      more.textContent = ''
      const head = document.createElement('option'); head.value = ''; head.textContent = 'More'; more.appendChild(head)
      folded.forEach((button, index) => { const option = document.createElement('option'); option.value = String(index); option.textContent = buttonText(button); option.disabled = button.disabled; more.appendChild(option) })
      more.__sig = sig
      more.value = ''
    }
    buttons.forEach(button => { if (button === keep) button.removeAttribute('data-phone-folded'); else button.setAttribute('data-phone-folded', '') })
    el.setAttribute('data-phone-actions', '')
  })
}

const FILTER = 'select, input[type="date"], input[type="month"], input[type="week"]'
// The one control in a box, if the box holds nothing else you can press or type into.
function soleControl(el) {
  if (el.matches('select, input')) return el
  const controls = el.querySelectorAll('select, input, textarea, button')
  return controls.length === 1 && controls[0].matches('select, input') ? controls[0] : null
}
// A box of controls (a second row of filters, maybe with a search box): its filter dropdowns.
function filterRow(el) {
  if (el.matches('select, input') || el.querySelector('button, textarea')) return null
  const kids = Array.from(el.children)
  if (kids.length < 2 || !kids.every(kid => soleControl(kid))) return null
  return kids.filter(kid => soleControl(kid).matches(FILTER))
}

// Three or more filter dropdowns in one box fold behind a "Filters" button; a search box stays in view.
function filterGroups(root) {
  root.querySelectorAll('div').forEach(el => {
    if (skipBox(el) || el.closest('.rc-tab-picker') || el.parentElement?.closest('[data-phone-filters]')) return
    // Plain text beside the filters ("12 records") stays where it is.
    const all = Array.from(el.children).filter(child => !child.classList.contains('rc-filters-btn') && (child.matches('select, input') || child.querySelector('select, input, textarea, button')))
    if (!el.hasAttribute('data-phone-filters') && all.filter(child => getComputedStyle(child).display !== 'none' || child.hasAttribute('data-phone-filter')).length < 2) return
    const items = []
    for (const child of all) {
      const control = soleControl(child)
      if (control) {
        if (control.type === 'checkbox' || control.type === 'radio') return
        if (control.matches(FILTER)) items.push(child)
        continue
      }
      const row = filterRow(child)
      if (!row) return
      items.push(...row)
    }
    if (items.length < 3) return
    let toggle = el.querySelector(':scope > .rc-filters-btn')
    if (!toggle) {
      toggle = document.createElement('button')
      toggle.type = 'button'
      toggle.className = 'rc-filters-btn'
      toggle.addEventListener('click', () => {
        const open = el.getAttribute('data-phone-filters') !== 'open'
        el.setAttribute('data-phone-filters', open ? 'open' : '')
        toggle.setAttribute('aria-expanded', String(open))
      })
      toggle.setAttribute('aria-expanded', 'false')
      const first = all.find(child => child === items[0] || child.contains(items[0]))
      el.insertBefore(toggle, first === items[0] ? first : first.nextSibling)
      el.setAttribute('data-phone-filters', '')
    }
    const changed = items.map(soleControl).filter(control => control.tagName === 'SELECT' && control.selectedIndex > 0).length
    const label = changed ? `Filters · ${changed}` : 'Filters'
    if (toggle.textContent !== label) toggle.textContent = label
    items.forEach(child => child.setAttribute('data-phone-filter', ''))
  })
}

const words = text => text.split(/\s+/).filter(Boolean).length
const plainText = el => !el.querySelector('input, select, textarea, button, table, img, svg, h1, h2, h3, ul, ol') && Array.from(el.querySelectorAll('*')).every(child => /^(SPAN|B|STRONG|EM|I|A|SMALL|CODE|BR)$/.test(child.tagName))
const boxed = el => { for (let node = el.parentElement, depth = 0; node && depth < 4; node = node.parentElement, depth += 1) { const st = getComputedStyle(node); if (parseFloat(st.borderTopWidth) > 0 || parseFloat(st.borderLeftWidth) > 0) return true; if (node.classList.contains('rc-main')) break } return false }

// Top of the screen: long "what this screen does" sentences are hidden; short count lines get a small box.
function tidyText(root) {
  const top = root.getBoundingClientRect().top + window.scrollY
  root.querySelectorAll('p, div, span').forEach(el => {
    if (el.hasAttribute('data-phone-intro') || el.hasAttribute('data-phone-chip')) return
    if (el.closest('table, [role="dialog"], .rc-topbar, button, label, [data-phone-keep]') || !plainText(el)) return
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text || (el.parentElement && el.parentElement !== root && plainText(el.parentElement) && (el.parentElement.textContent || '').trim() === text)) return
    const box = el.getBoundingClientRect()
    if (!box.height || box.top + window.scrollY - top > 260 || boxed(el)) return
    const size = parseFloat(getComputedStyle(el).fontSize)
    if (size > 15) return
    const counts = (text.match(/\d+/g) || []).length
    if (counts >= 2 && text.length <= 110 && /[·•|]/.test(text)) el.setAttribute('data-phone-chip', '')
    else if (counts <= (words(text) >= 10 ? 2 : 0) && !/%|KES|:\s*\d/.test(text) && words(text) >= 6) el.setAttribute('data-phone-intro', '')
  })
}

function markRepeatedHeading(root, title) {
  root.querySelectorAll('[data-phone-dup]').forEach(el => el.removeAttribute('data-phone-dup'))
  const want = firstWord(title)
  if (!want) return
  const heading = Array.from(root.querySelectorAll('h1, h2')).slice(0, 3).find(el => firstWord(el.textContent) === want)
  if (heading) heading.setAttribute('data-phone-dup', '')
}

// A number tile: short text with one big number in it, and nothing to type into.
function isTile(el) {
  if (el.querySelector('input, select, textarea, table')) return false
  const text = (el.textContent || '').trim()
  if (!text || text.length > 90) return false
  return Array.from(el.querySelectorAll('*')).some(child => child.children.length === 0 && /\d/.test(child.textContent || '') && parseFloat(getComputedStyle(child).fontSize) >= 19)
}

function fitRows(root) {
  const width = root.clientWidth
  root.querySelectorAll('div, section, form').forEach(el => {
    if (el.closest('.rc-topbar, .rc-tab-picker, [data-phone-picked], table, [data-phone-keep]')) return
    const style = getComputedStyle(el)
    const kids = Array.from(el.children).filter(child => getComputedStyle(child).display !== 'none')
    if (kids.length < 2) return
    if (style.display === 'flex' && style.flexDirection.startsWith('row') && el.scrollWidth > el.clientWidth + 2 && !el.hasAttribute('data-phone-wrap')) {
      el.setAttribute('data-phone-wrap', kids.length >= 3 && kids.every(isTile) ? 'tiles' : '')
    } else if (style.display === 'grid' && !el.hasAttribute('data-phone-tiles') && kids.length <= 12) {
      const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length
      const tooWide = el.scrollWidth > el.clientWidth + 2
      const tiles = kids.filter(isTile)
      if (kids.length >= 3 && el.clientWidth <= width && tiles.length >= Math.ceil(kids.length * 0.75) && (columns <= 2 || tiles.length === kids.length)) {
        el.setAttribute('data-phone-tiles', '')
        kids.forEach(child => { if (!tiles.includes(child)) child.setAttribute('data-phone-wide', '') })
      } else if (columns <= 2 && kids.length === 2 && el.clientWidth <= width && tiles.length === 2) el.setAttribute('data-phone-tiles', '')
      else if (tooWide) el.setAttribute('data-phone-tiles', 'stack')
    }
  })
}

export default function PhoneEnhancer({ active, title, rootSelector = '.rc-content' }) {
  useEffect(() => {
    if (!active) return undefined
    const root = document.querySelector(rootSelector)
    if (!root) return undefined
    let queued = false
    let fitTimer = 0
    const run = () => {
      queued = false
      root.querySelectorAll('[role="tablist"]').forEach(list => syncPicker(list))
      buttonGroups(root)
      actionRows(root)
      filterGroups(root)
      // A picker whose tabs are gone (screen changed) is removed.
      root.querySelectorAll('.rc-tab-picker').forEach(picker => { if (!picker.__list?.isConnected || picker.nextElementSibling !== picker.__list) picker.remove() })
      markRepeatedHeading(root, title)
      // Measuring every box is slower, so it waits until the screen has settled.
      window.clearTimeout(fitTimer)
      fitTimer = window.setTimeout(() => { fitRows(root); tidyText(root) }, 250)
    }
    const observer = new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run) } })
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'style'] })
    run()
    return () => {
      observer.disconnect()
      window.clearTimeout(fitTimer)
      root.querySelectorAll('.rc-tab-picker, .rc-more, .rc-filters-btn').forEach(el => el.remove())
      for (const name of ['data-phone-actions', 'data-phone-folded', 'data-phone-filters', 'data-phone-filter', 'data-phone-intro', 'data-phone-chip', 'data-phone-wide']) root.querySelectorAll(`[${name}]`).forEach(el => el.removeAttribute(name))
      root.querySelectorAll('[data-phone-picked]').forEach(el => el.removeAttribute('data-phone-picked'))
      root.querySelectorAll('[data-phone-dup]').forEach(el => el.removeAttribute('data-phone-dup'))
      root.querySelectorAll('[data-phone-wrap]').forEach(el => el.removeAttribute('data-phone-wrap'))
      root.querySelectorAll('[data-phone-tiles]').forEach(el => el.removeAttribute('data-phone-tiles'))
    }
  }, [active, title, rootSelector])
  return null
}
