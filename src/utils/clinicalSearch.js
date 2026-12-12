// Search for clinical guides and care pathways: every word must match somewhere (title, topic, summary or the
// body), common short forms and plain words find the medical term ("sugar" finds diabetes, "tb" finds
// tuberculosis), and the best matches come first: a hit in the title counts most, one in the body least.

// Each group: words that mean the same thing when searching. Any word typed finds all of its group.
const SYNONYMS = [
  ['tb', 'tuberculosis', 'anti-tuberculosis', 'antituberculosis'],
  ['hiv', 'art', 'antiretroviral', 'arv'],
  ['dm', 'diabetes', 'diabetic', 'sugar', 'glucose', 'insulin', 'hyperglycaemia', 'hypoglycaemia'],
  ['htn', 'hypertension', 'pressure', 'bp', 'hypertensive'],
  ['uti', 'urinary', 'urine', 'urinalysis', 'cystitis', 'pyelonephritis'],
  ['fever', 'febrile', 'pyrexia', 'temperature'],
  ['child', 'children', 'baby', 'infant', 'paediatric', 'pediatric', 'newborn', 'neonate', 'neonatal'],
  ['pregnant', 'pregnancy', 'antenatal', 'anc', 'obstetric', 'maternal', 'labour', 'labor', 'postnatal', 'postpartum'],
  ['heart', 'cardiac', 'cardiology', 'cardiovascular', 'endocarditis'],
  ['kidney', 'renal', 'nephrology', 'ckd', 'aki', 'dialysis'],
  ['liver', 'hepatic', 'hepatitis', 'jaundice'],
  ['breath', 'breathing', 'respiratory', 'pneumonia', 'asthma', 'copd', 'cough', 'wheeze'],
  ['stroke', 'cva', 'cerebrovascular'],
  ['fit', 'fits', 'seizure', 'seizures', 'convulsion', 'convulsions', 'epilepsy'],
  ['antibiotic', 'antibiotics', 'antimicrobial', 'amr', 'stewardship'],
  ['infection', 'infections', 'infectious', 'sepsis', 'septic'],
  ['mental', 'depression', 'anxiety', 'psychosis', 'psychiatric', 'suicide'],
  ['bleed', 'bleeding', 'haemorrhage', 'hemorrhage', 'pph'],
  ['blood', 'transfusion', 'anaemia', 'anemia', 'haemoglobin', 'hemoglobin'],
  ['pain', 'analgesia', 'analgesic'],
  ['flu', 'influenza'],
  ['meningitis', 'meningeal'],
  ['diarrhoea', 'diarrhea', 'gastroenteritis', 'dehydration', 'ors'],
  ['cancer', 'oncology', 'tumour', 'tumor', 'malignancy'],
]

const GROUP_BY_WORD = new Map()
SYNONYMS.forEach((group) => group.forEach((word) => GROUP_BY_WORD.set(word, group)))

export const normalise = (text) => String(text ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

// The words to look for for one typed word: itself plus its group.
function alternatives(word) {
  const group = GROUP_BY_WORD.get(word) || [...GROUP_BY_WORD.keys()].filter((key) => word.length >= 4 && key.startsWith(word)).flatMap((key) => GROUP_BY_WORD.get(key))
  return [...new Set([word, ...(group || []).map(normalise)])]
}

// True when one of the words in `text` starts with `term` (so "diabet" finds "diabetes"); short terms (2 letters,
// like "tb") must be the whole word.
function hasWord(words, term) {
  if (term.includes(' ')) return ` ${words.join(' ')} `.includes(` ${term}`)
  return words.some((word) => (term.length <= 2 ? word === term : word.startsWith(term)))
}

const WEIGHTS = { title: 6, topic: 3, summary: 2, body: 1 }

// fields(item) -> { title, topic, summary, body: [lines] }. Returns [{ item, score, snippet }], best first;
// with no query, every item in its original order.
export function searchClinical(items, query, fields) {
  const terms = normalise(query).split(' ').filter(Boolean)
  if (!terms.length) return items.map((item) => ({ item, score: 0, snippet: '' }))
  const results = []
  items.forEach((item, index) => {
    const f = fields(item)
    const parts = {
      title: normalise(f.title).split(' '),
      topic: normalise(f.topic).split(' '),
      summary: normalise(f.summary).split(' '),
    }
    const bodyLines = (f.body || []).filter(Boolean).map(String)
    const body = bodyLines.map((line) => normalise(line).split(' '))
    let score = 0
    let snippet = ''
    for (const term of terms) {
      const options = alternatives(term)
      let best = 0
      for (const option of options) {
        for (const key of ['title', 'topic', 'summary']) if (hasWord(parts[key], option)) best = Math.max(best, WEIGHTS[key] * (option === term ? 1 : 0.8))
        const line = body.findIndex((words) => hasWord(words, option))
        if (line >= 0) {
          best = Math.max(best, WEIGHTS.body * (option === term ? 1 : 0.8))
          if (!snippet) snippet = bodyLines[line]
        }
      }
      if (!best) return // every word must match somewhere
      score += best
    }
    const inHeading = terms.every((term) => alternatives(term).some((option) => hasWord([...parts.title, ...parts.topic, ...parts.summary], option)))
    results.push({ item, score: score - index / 10000, snippet: inHeading ? '' : snippet })
  })
  return results.sort((a, b) => b.score - a.score)
}

export const guideFields = (guide) => ({
  title: guide.title,
  topic: guide.topic,
  summary: guide.summary,
  body: [...(guide.sections || []).flatMap((section) => [section.heading, ...(section.points || [])]), ...(guide.kenya || [])],
})

export const pathwayFields = (pathway) => ({
  title: pathway.title,
  topic: pathway.category,
  summary: `${pathway.summary || ''} ${(pathway.match || []).join(' ')}`,
  body: [...(pathway.stages || []).flatMap((stage) => [stage.heading, ...(stage.points || [])]), ...(pathway.redFlags || [])],
})
