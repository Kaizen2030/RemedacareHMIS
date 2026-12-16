import { describe, expect, it } from 'vitest'
import { markTiles, stripColumns } from './DeskTidy'

const tiles = (n) => Array.from({ length: n }, (_, i) => `<div style="border:1px solid #ddd"><div>Label</div><div style="font-size:20px">${i}</div><div>note</div></div>`).join('')
const page = (html) => { const root = document.createElement('div'); root.className = 'rc-main'; root.innerHTML = html; document.body.replaceChildren(root); markTiles(root); return root }

describe('compact number boxes', () => {
  it('keeps rows full', () => {
    expect(stripColumns(12, 1200)).toBe(6)
    expect(stripColumns(4, 1200)).toBe(4)
    expect(stripColumns(9, 1200)).toBe(9)
    expect(stripColumns(6, 400)).toBe(3)
  })
  it('up to six numbers join into one strip; more become small cards', () => {
    const four = page(`<div style="display:grid">${tiles(4)}</div>`).firstElementChild
    expect(four.getAttribute('data-tiles')).toBe('strip')
    expect(four.firstElementChild.hasAttribute('data-tile-line')).toBe(true)
    expect(page(`<div style="display:grid">${tiles(8)}</div>`).firstElementChild.getAttribute('data-tiles')).toBe('cards')
  })
  it('leaves forms alone, and lifts a white box but not the box inside it', () => {
    const root = page('<div style="display:grid"><label>1<input></label><label>2<input></label><label>3<input></label></div><div id="a" style="background:#fff;border-radius:12px"><div id="b" style="background:#fff;border-radius:12px">x</div></div>')
    expect(root.querySelector('[data-tiles]')).toBeNull()
    expect(root.querySelector('#a').hasAttribute('data-raised')).toBe(true)
    expect(root.querySelector('#b').hasAttribute('data-raised')).toBe(false)
  })
})
