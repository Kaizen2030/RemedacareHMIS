import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DrugPhoto, { drugForm } from './DrugPhoto'

describe('drug photo', () => {
  it('opens the pack photo large and closes with Escape', () => {
    render(<DrugPhoto item={{ drug_name: 'Amoxil 500mg', image_url: 'https://x.test/a.webp' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge photo of Amoxil 500mg' }))
    expect(screen.getByRole('dialog', { name: 'Photo of Amoxil 500mg' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('draws the drug form when there is no photo or the photo fails to load', () => {
    const { container } = render(<DrugPhoto item={{ drug_name: 'Calpol syrup', image_url: 'https://x.test/gone.webp' }} />)
    fireEvent.error(container.querySelector('img'))
    expect(container.querySelector('[data-drug-form="liquid"]')).toBeTruthy()
    expect(drugForm({ drug_name: 'Ceftriaxone 1g vial' })).toBe('injection')
    expect(drugForm(null, 'Paracetamol 500mg')).toBe('tablet')
  })
})
