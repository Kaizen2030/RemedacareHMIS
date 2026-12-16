import { describe, expect, it } from 'vitest'
import { needsSubstitutionNote, readSubstitution, substitutionLine } from './substitution'

describe('drug substitution record', () => {
  it('reads back what was changed, why and by whom, from instructions or notes', () => {
    const line = substitutionLine({ from: 'Amoxicillin 500mg', to: 'Azithromycin 500mg (Zithromax)', reason: 'Allergy', note: 'rash (2024)', oldDose: '1 cap TDS', by: 'Peter Kiprop' })
    const read = { from: 'Amoxicillin 500mg', to: 'Azithromycin 500mg (Zithromax)', reason: 'Allergy: rash 2024', by: 'Peter Kiprop' }
    expect(readSubstitution({ instructions: `Take after food\n${line}` })).toEqual(read)
    expect(readSubstitution({ notes: line })).toEqual(read)
  })

  it('keeps the doctor\'s first drug when a line is changed twice', () => {
    const one = substitutionLine({ from: 'A', to: 'B', reason: 'Out of stock', by: 'P' })
    const two = substitutionLine({ from: 'B', to: 'C', reason: 'Cheaper option', by: 'P' })
    expect(readSubstitution({ instructions: `${one}\n${two}` })).toMatchObject({ from: 'A', to: 'C', reason: 'Cheaper option' })
    expect(readSubstitution({ instructions: 'Take after food' })).toBeNull()
  })

  it('asks for a note on clinical reasons and dangerous picks only', () => {
    expect(needsSubstitutionNote('Out of stock')).toBe(false)
    expect(needsSubstitutionNote('Out of stock', true)).toBe(true)
    expect(needsSubstitutionNote('Drug interaction')).toBe(true)
  })
})
