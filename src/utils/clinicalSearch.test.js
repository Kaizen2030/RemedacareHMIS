import { describe, expect, it } from 'vitest'
import { CLINICAL_GUIDES } from '../data/clinicalGuides'
import { CARE_PATHWAYS } from '../data/carePathways'
import { guideFields, pathwayFields, searchClinical } from './clinicalSearch'

const titles = (results) => results.map((r) => r.item.title)

describe('clinical search', () => {
  it('no query keeps every item in order', () => {
    expect(titles(searchClinical(CLINICAL_GUIDES, '  ', guideFields))).toEqual(CLINICAL_GUIDES.map((g) => g.title))
  })

  it('short forms and plain words find the medical term', () => {
    expect(titles(searchClinical(CLINICAL_GUIDES, 'tb', guideFields)).join(' ')).toMatch(/tubercul/i)
    expect(titles(searchClinical(CARE_PATHWAYS, 'sugar', pathwayFields)).join(' ')).toMatch(/diabet/i)
  })

  it('title hits rank above body hits, and body hits say where they matched', () => {
    const results = searchClinical(CLINICAL_GUIDES, 'malaria', guideFields)
    expect(results[0].item.title).toMatch(/malaria/i)
    expect(results[0].snippet).toBe('')
    const bodyOnly = results.find((r) => !/malaria/i.test(`${r.item.title} ${r.item.topic} ${r.item.summary}`))
    if (bodyOnly) expect(bodyOnly.snippet).toMatch(/malaria/i)
  })

  it('every word must match, so more words narrow the list', () => {
    const one = searchClinical(CARE_PATHWAYS, 'malaria', pathwayFields).length
    const two = searchClinical(CARE_PATHWAYS, 'malaria pregnancy', pathwayFields).length
    expect(two).toBeLessThanOrEqual(one)
    expect(searchClinical(CARE_PATHWAYS, 'zzqx', pathwayFields)).toEqual([])
  })

  it('a word in part ("diabet") still matches', () => {
    expect(searchClinical(CARE_PATHWAYS, 'diabet', pathwayFields).length).toBeGreaterThan(0)
  })
})
