// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ClerkingPaste, ClerkingSections, ClerkingView } from './ClerkingNotes'
import { CLERKING, composeNotes, hasPhrase, mergeSections, parseNotes, sectionsForPatient, splitFullNote, togglePhrase } from '../utils/clerking'

afterEach(cleanup)

const NOTE = `Clerking (doctor)
Presenting complaint: polydipsia and nocturia × 2 months.
History of presenting illness: gradual onset. Weight loss of 3 kg despite eating well. Recurrent
vulvovaginal candidiasis. No numbness of the feet.
Past history: 3 pregnancies. The last baby weighed 4.3 kg (a clue to past undiagnosed gestational
diabetes). Never told she has high BP.
Drug history: none regularly. Uses herbal "slimming tea" sometimes.
Family history: mother type 2 diabetes with amputation.
Social history: sells vegetables.
No alcohol, no smoking.
Examination: well, not dehydrated. Skin tags on the neck. Feet: pulses present, monofilament felt at
all 10 sites. Eyes: no obvious retinopathy on direct fundoscopy.`

describe('clerking text', () => {
  it('splits a pasted note at its headings and joins broken lines', () => {
    const n = splitFullNote(NOTE)
    expect(n.complaint).toBe('polydipsia and nocturia × 2 months.')
    expect(n.history.hpi).toBe('gradual onset. Weight loss of 3 kg despite eating well. Recurrent vulvovaginal candidiasis. No numbness of the feet.')
    expect(n.history.past).toContain('gestational diabetes). Never told she has high BP.')
    expect(n.history.drugs).toContain('slimming tea')
    expect(n.history.family).toBe('mother type 2 diabetes with amputation.')
    expect(n.history.social).toBe('sells vegetables. No alcohol, no smoking.')
    expect(n.exam.general).toBe('well, not dehydrated. Skin tags on the neck.')
    expect(n.exam.feet).toBe('pulses present, monofilament felt at all 10 sites.')
    expect(n.exam.eyes).toBe('no obvious retinopathy on direct fundoscopy.')
  })

  it('saves and reads back every section unchanged', () => {
    for (const [group, sections] of Object.entries(CLERKING)) {
      const all = Object.fromEntries(sections.map((x) => [x.key, `text one for ${x.key}\nsecond line`]))
      expect(parseNotes(group, composeNotes(group, all))).toEqual(all)
    }
  })

  it('keeps old unlabelled notes and text added later by other tools', () => {
    expect(parseNotes('history', 'Fever for 3 days\nand cough')).toEqual({ hpi: 'Fever for 3 days\nand cough' })
    const later = `${composeNotes('exam', { eyes: 'normal' })}\n\nVision score 3`
    expect(parseNotes('exam', later)).toEqual({ eyes: 'normal', general: 'Vision score 3' })
  })

  it('merging never loses or repeats text', () => {
    expect(mergeSections({ past: 'Asthma.' }, { past: 'Asthma.', family: 'Stroke' })).toEqual({ past: 'Asthma.', family: 'Stroke' })
  })

  it('a quick pick turns on and off, and "Fever" is not confused with "No fever"', () => {
    const on = togglePhrase('3 pregnancies', 'No fever')
    expect(on).toBe('3 pregnancies. No fever.')
    expect(hasPhrase(on, 'Fever')).toBe(false)
    expect(togglePhrase(on, 'No fever')).toBe('3 pregnancies.')
  })

  it('shows only the sections that fit the patient, but never hides filled ones', () => {
    const keys = (p, filled) => sectionsForPatient('history', p, filled).map((x) => x.key)
    expect(keys({ gender: 'Male', age: 40 })).not.toContain('obs')
    expect(keys({ gender: 'Female', age: 40 })).toContain('obs')
    expect(keys({ gender: 'Male', age: 3 })).toContain('birth')
    expect(keys({ gender: 'Male', age: 40 }, { obs: 'x' })).toContain('obs')
  })
})

function Form() {
  const [text, setText] = useState('')
  return <><ClerkingSections group="history" patient={{ gender: 'Female', age: 46 }} value={text} onChange={setText} /><output data-testid="saved">{text}</output><button onClick={() => setText('Past history: Asthma')}>load draft</button></>
}

describe('clerking boxes', () => {
  it('opens a section, takes typing with spaces and quick picks, and follows a loaded draft', () => {
    render(<Form />)
    expect(screen.queryByRole('textbox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^.?Drug history/ }))
    const box = screen.getByRole('textbox', { name: 'Drug history' })
    fireEvent.change(box, { target: { value: 'metformin ' } })
    expect(box.value).toBe('metformin ')
    fireEvent.click(screen.getByRole('button', { name: 'No steroids' }))
    expect(screen.getByTestId('saved').textContent).toBe('Drug history: metformin. No steroids.')
    expect(screen.getByText('1 of 6 filled')).toBeTruthy()
    fireEvent.click(screen.getByText('load draft'))
    expect(box.value).toBe('')
    expect(screen.getByText('Asthma')).toBeTruthy()
  })

  it('refuses a paste with no headings and keeps the text', () => {
    let got = null
    render(<ClerkingPaste onSplit={(n) => { got = n }} />)
    fireEvent.click(screen.getByText('Paste full notes'))
    const box = screen.getByRole('textbox', { name: 'Full notes' })
    fireEvent.change(box, { target: { value: 'just a cough' } })
    fireEvent.click(screen.getByText('Split into boxes'))
    expect(got).toBeNull()
    expect(box.value).toBe('just a cough')
    fireEvent.change(box, { target: { value: NOTE } })
    fireEvent.click(screen.getByText('Split into boxes'))
    expect(got.found).toBe(9)
  })

  it('the reader sees one line per section and clicks to open it', () => {
    render(<ClerkingView history={'Cough\n\nFamily history: Stroke'} exam="" plan={null} />)
    const row = screen.getByRole('button', { name: /Family history/ })
    expect(row.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(row)
    expect(row.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Stroke')).toBeTruthy()
  })
})
