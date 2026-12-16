import { canonicalizePrescriptionDrug, findInventoryMatch, getDrugAvailability, normalizeDrugText, suggestDrugs } from './pharmacy'

describe('pharmacy utilities', () => {
  it('normalizes drug names into searchable text', () => {
    expect(normalizeDrugText(' Amox/Clav 625mg ')).toBe('amox clav 625mg')
    expect(normalizeDrugText(null)).toBe('')
  })

  it('finds the best inventory match from exact and fuzzy candidates', () => {
    const inventory = [
      { id: '1', drug_name: 'Amoxicillin', generic_name: 'Amoxicillin', category: 'Antibiotic', strength: '500mg' },
      { id: '2', drug_name: 'Co-amoxiclav', generic_name: 'Amoxicillin Clavulanate', category: 'Antibiotic', strength: '625mg' },
      { id: '3', drug_name: 'Ceftriaxone', generic_name: 'Ceftriaxone', category: 'Injection', strength: '1g' },
    ]

    expect(findInventoryMatch('Co Amoxiclav 625', inventory)?.id).toBe('2')
    expect(findInventoryMatch('ctx', inventory)?.id).toBe('3')
    expect(findInventoryMatch('unknown', inventory)).toBeNull()
  })

  describe('never swaps a strength or a drug', () => {
    const d = (drug_name, generic_name, strength, quantity_in_stock = 10) => ({ id: drug_name, drug_name, generic_name, strength, quantity_in_stock })
    const stock = [d('Bio-Met 850 mg', 'Metformin', '850 mg'), d('Comet 500 mg', 'Metformin', '500 mg', 0), d('Flomet 500 mg', 'Metformin', '500 mg'), d('Lofin 500 mg SR', 'Metformin', '500 mg SR'),
      d('Amaryl 1 mg', 'Glimepiride', '1 mg'), d('Amaryl 4 mg', 'Glimepiride', '4 mg'), d('Amaryl M 2 mg / 500 mg', 'Glimepiride + metformin', '2 mg / 500 mg'),
      d('Atin 50 mg', 'Atenolol', '50 mg'), d('Brinerdin', 'Reserpine + clopamide + dihydroergocristine', '0.1/5/0.5 mg'), d('KT 15%', 'Potassium chloride', '15%'),
      d('Augmentin 625 mg', 'Amoxicillin + clavulanate', '625 mg'), d('Augmentin 1 g', 'Amoxicillin + clavulanate', '1 g'), d('Amax 5 mg', 'Amlodipine', '5 mg')]
    const name = (q) => findInventoryMatch(q, stock)?.drug_name

    it('keeps the strength written, and takes the brand that is in stock', () => {
      expect(name('Amaryl 4 mg')).toBe('Amaryl 4 mg')
      expect(name('Metformin 500 mg')).toBe('Flomet 500 mg')
      expect(name('Metformin 500mg SR')).toBe('Lofin 500 mg SR')
      expect(name('metformin 850mg tablets')).toBe('Bio-Met 850 mg')
      expect(name('Augmentin 1000 mg')).toBe('Augmentin 1 g')
      expect(name('Amaryl 3 mg')).toBeUndefined()
    })
    it('asks instead of guessing when the strength is missing', () => {
      expect(name('Amaryl')).toBeUndefined()
      expect(canonicalizePrescriptionDrug('Amaryl', stock)).toBe('Amaryl')
      expect(getDrugAvailability('Amaryl', 1, stock).label).toMatch(/Choose/)
      expect(name('Amlodipine')).toBe('Amax 5 mg')
    })
    it('does not match a different drug', () => {
      for (const q of ['Nystatin drops', 'Codeine', 'Amoxicillin 500 mg', 'Amoxicillin', 'Amlodipine + valsartan 5 mg', 'Ektacol', 'Glibenclamide 5 mg']) expect(name(q), q).toBeUndefined()
    })
    it('suggests by brand, generic and strength', () => {
      expect(suggestDrugs('metf 500', stock).map((x) => x.item.drug_name)).toEqual(expect.arrayContaining(['Comet 500 mg', 'Flomet 500 mg']))
      expect(suggestDrugs('amaryl 4', stock).map((x) => x.item.drug_name)).toEqual(['Amaryl 4 mg'])
    })
  })
})
