// Doctor's clerking in sections. Each group (history, examination, plan) is still saved as ONE text field, one labelled
// line per section ("Past history: ..."), so old notes, reports and databases keep working and no new columns are needed.
// Text without a label belongs to the group's first section.

const S = (key, label, aliases, hint, chips = [], extra = {}) => ({ key, label, aliases, hint, chips, ...extra })

export const CLERKING = {
  history: [
    S('hpi', 'History of presenting illness', ['history of presenting complaint', 'history of present illness', 'hpi', 'hpc', 'history'], 'Onset, duration, course, what makes it better or worse, what is absent',
      ['Gradual onset', 'Sudden onset', 'Getting worse', 'Weight loss', 'Fever', 'No fever', 'No vomiting', 'No chest pain', 'No breathlessness', 'No abdominal pain']),
    S('past', 'Past history', ['past medical history', 'past medical and surgical history', 'past surgical history', 'pmh', 'pmhx'], 'Illnesses, operations, admissions, transfusions',
      ['No chronic illness', 'Hypertension', 'Diabetes', 'Asthma', 'Epilepsy', 'HIV on treatment', 'Previous TB', 'Previous surgery', 'No previous admission']),
    S('drugs', 'Drug history', ['medication history', 'medications', 'current medications', 'drug hx', 'dhx'], 'Prescribed, bought over the counter, herbal',
      ['None regularly', 'Herbal medicine', 'Buys painkillers (NSAIDs)', 'No steroids', 'On contraception', 'Misses doses']),
    S('obs', 'Obstetric and gynaecology history', ['obstetric history', 'gynaecological history', 'obs/gynae history', 'obstetric', 'obs & gynae'], 'Last period, pregnancies, deliveries, contraception',
      ['Regular periods', 'Not pregnant', 'Pregnant', 'Menopause', 'Previous caesarean'], { only: 'female' }),
    S('birth', 'Birth, growth and immunisation', ['birth history', 'immunisation history', 'developmental history'], 'Birth, feeding, milestones, vaccines',
      ['Born at term', 'Born preterm', 'Immunisation up to date', 'Immunisation missed', 'Milestones normal', 'Breastfeeding'], { only: 'child' }),
    S('family', 'Family history', ['family hx', 'fhx'], 'Illness in parents, siblings, children',
      ['Nothing relevant', 'Diabetes', 'Hypertension', 'Stroke', 'Heart disease', 'Cancer', 'Sickle cell', 'TB contact']),
    S('social', 'Social history', ['social hx', 'shx'], 'Work, home, diet, alcohol, smoking',
      ['No alcohol', 'Drinks alcohol', 'No smoking', 'Smokes', 'Lives alone', 'Inactive work']),
  ],
  exam: [
    S('general', 'General examination', ['examination', 'examination findings', 'on examination', 'general', 'o/e'], 'How the patient looks, hydration, pallor, oedema',
      ['Well', 'Sick looking', 'Not dehydrated', 'Dehydrated', 'No pallor', 'Pallor', 'No jaundice', 'Jaundice', 'No oedema', 'Oedema']),
    S('head', 'Head, neck and ENT', ['head and neck', 'ent', 'neck', 'throat'], 'Throat, ears, thyroid, lymph nodes',
      ['No goitre', 'Goitre', 'Throat clear', 'Inflamed tonsils', 'No enlarged lymph nodes']),
    S('eyes', 'Eyes', ['eye', 'fundoscopy'], 'Vision, pupils, fundoscopy',
      ['Pupils equal and reactive', 'Vision normal', 'No retinopathy seen', 'Refer for dilated eye exam']),
    S('chest', 'Chest and breathing', ['chest', 'respiratory', 'respiratory system', 'lungs'], 'Air entry, added sounds, work of breathing',
      ['Lungs clear', 'Crackles', 'Wheeze', 'Deep fast breathing', 'No respiratory distress']),
    S('heart', 'Heart and circulation', ['heart', 'cardiovascular', 'cardiovascular system', 'cvs'], 'Heart sounds, pulses, capillary refill',
      ['Heart sounds normal', 'Murmur', 'Irregular pulse', 'Capillary refill under 2 s']),
    S('abdomen', 'Abdomen', ['abdominal', 'gastrointestinal', 'git', 'per abdomen'], 'Tenderness, masses, liver, spleen',
      ['Soft, not tender', 'Tender', 'Guarding', 'Enlarged liver', 'Bowel sounds present']),
    S('neuro', 'Nerves and mental state', ['neuro', 'neurological', 'cns', 'nervous system', 'mental state'], 'GCS, power, reflexes, sensation, mood',
      ['Alert and oriented', 'Confused', 'GCS 15/15', 'No focal weakness', 'Neck stiffness', 'No neck stiffness']),
    S('skin', 'Skin', ['dermatological'], 'Rash, wounds, colour',
      ['No rash', 'Rash', 'Wound', 'Acanthosis nigricans', 'No purple stretch marks']),
    S('limbs', 'Limbs and back', ['musculoskeletal', 'msk', 'limbs', 'back'], 'Joints, movement, spine',
      ['Full movement', 'Joint swelling', 'Calf tender', 'Spine not tender']),
    S('feet', 'Feet', ['foot', 'foot examination', 'diabetic foot', 'examination of the foot'], 'Pulses, monofilament, ulcers',
      ['Pulses present', 'Weak pulses', 'Monofilament felt at 10/10', 'Reduced sensation', 'No ulcers', 'Ulcer']),
  ],
  plan: [
    S('plan', 'Treatment plan', ['plan', 'management', 'management plan', 'treatment'], 'What will be done and why'),
    S('monitor', 'Monitoring and targets', ['monitoring', 'targets'], 'What to check, how often, the target',
      ['Daily weight', 'Blood sugar 4 times a day', 'BP at each visit', 'Intake and output chart']),
    S('advice', 'Advice given', ['advice', 'lifestyle', 'lifestyle advice', 'counselling'], 'Diet, activity, how to take medicines',
      ['Diet advice given', 'Exercise 30 min, 5 days a week', 'Stop smoking', 'Medicine use explained']),
    S('return', 'When to come back', ['safety-net', 'safety net', 'return if', 'red flags'], 'Danger signs the patient was told about',
      ['Come back if worse', 'Come back if vomiting', 'Come back if fever continues']),
  ],
}

export const GROUP_LABEL = { history: 'History', exam: 'Examination', plan: 'Plan' }

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const namesOf = (group) => CLERKING[group].flatMap((sec) => [sec.label, ...sec.aliases].map((name) => [name.toLowerCase(), sec.key]))
// longest first, so "past medical history" wins over "history"
const pattern = (names) => names.map(([name]) => name).sort((a, b) => b.length - a.length).map(esc).join('|')

const lineRules = Object.fromEntries(Object.keys(CLERKING).map((group) => {
  const names = namesOf(group)
  return [group, { map: new Map(names), re: new RegExp(`^\\s*(${pattern(names)})\\s*:\\s*(.*)$`, 'i') }]
}))

/** Saved text -> { sectionKey: text }. Nothing is dropped: unlabelled text goes to the first section. */
export function parseNotes(group, text) {
  const { map, re } = lineRules[group]
  const first = CLERKING[group][0].key
  const out = {}
  const add = (key, line) => { out[key] = out[key] ? `${out[key]}\n${line}` : line }
  let cur = first
  for (const line of String(text || '').replace(/\r/g, '').split('\n')) {
    const m = line.match(re)
    if (m) {
      cur = map.get(m[1].toLowerCase())
      if (m[2].trim()) add(cur, m[2].trim())
    } else if (!line.trim()) {
      if (out[cur]) cur = first // a blank line closes a section (text added later by other tools)
    } else add(cur, line.trimEnd())
  }
  return out
}

/** { sectionKey: text } -> saved text. */
export function composeNotes(group, sections = {}) {
  const clean = (x) => String(x || '').trim().replace(/\n\s*\n+/g, '\n')
  const [first, ...rest] = CLERKING[group]
  const labelled = rest.filter((sec) => clean(sections[sec.key])).map((sec) => `${sec.label}: ${clean(sections[sec.key])}`).join('\n')
  return [clean(sections[first.key]), labelled].filter(Boolean).join('\n\n')
}

export const filledSections = (group, text) => {
  const got = parseNotes(group, text)
  return CLERKING[group].filter((sec) => got[sec.key]).map((sec) => ({ ...sec, text: got[sec.key] }))
}

// ---- full notes typed or pasted in one go ---------------------------------------------------------------------------
const FULL = [
  ...['presenting complaint', 'presenting complaints', 'chief complaint', 'complaint', 'pc'].map((x) => [x, 'complaint', null]),
  ...['diagnosis', 'impression', 'working diagnosis'].map((x) => [x, 'diagnosis', null]),
  ...Object.keys(CLERKING).flatMap((group) => namesOf(group).map(([name, key]) => [name, group, key])),
]
const fullMap = new Map(FULL.map(([name, group, key]) => [name, { group, key }]))
const fullRe = new RegExp(`(^|\\n|[.;]\\s+)[ \\t]*(?:[•*\\-–]\\s*)?(${pattern(FULL)})[ \\t]*(?:\\([^)\\n]*\\))?[ \\t]*:`, 'gi')

/** A whole clerking note -> { complaint, diagnosis, history:{}, exam:{}, plan:{}, found } split at its headings. */
export function splitFullNote(raw) {
  const text = String(raw || '').replace(/\r/g, '').replace(/^\s*(?:\d+\.\s*)?clerking\b[^\n:]*$/gim, '')
  const out = { complaint: '', diagnosis: '', history: {}, exam: {}, plan: {}, found: 0 }
  // lines broken by a PDF are joined again; bullets keep their own line
  const tidy = (x) => x.split(/\n+(?=\s*[•*–-]\s)/).map((part) => part.replace(/^\s*[•*–-]\s+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n')
  const put = ({ group, key }, chunk) => {
    const value = tidy(chunk)
    if (!value) return
    const join = (old) => (old ? `${old}\n${value}` : value)
    if (key) out[group][key] = join(out[group][key])
    else out[group] = join(out[group])
  }
  let target = { group: 'history', key: 'hpi' }
  let from = 0
  for (const m of text.matchAll(fullRe)) {
    put(target, text.slice(from, m.index) + m[1].trim()) // keep the full stop that ended the sentence before
    target = fullMap.get(m[2].toLowerCase())
    from = m.index + m[0].length
    out.found += 1
  }
  put(target, text.slice(from))
  return out
}

/** Add b under a without losing or repeating anything. */
export const appendText = (a, b, sep = '\n') => {
  const x = String(a || '').trim(), y = String(b || '').trim()
  return !y || x.toLowerCase().includes(y.toLowerCase()) ? x : [x, y].filter(Boolean).join(sep)
}

export const mergeSections = (a = {}, b = {}) => {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = appendText(out[k], v)
  return out
}

// ---- quick picks: one short sentence in the box, on or off ----------------------------------------------------------
const pieces = (text) => String(text || '').split(/(?<=[.;])\s+|\n/).map((x) => x.trim()).filter(Boolean)
const bare = (x) => x.replace(/[.;]+$/, '').trim().toLowerCase()
export const hasPhrase = (text, phrase) => pieces(text).some((x) => bare(x) === bare(phrase))
export function togglePhrase(text, phrase) {
  if (hasPhrase(text, phrase)) {
    return String(text).split('\n').map((line) => line.split(/(?<=[.;])\s+/).filter((x) => bare(x) !== bare(phrase)).join(' ')).filter((x) => x.trim()).join('\n')
  }
  const old = String(text || '').trimEnd()
  return `${old}${old && !/[.;:!?]$/.test(old) ? '.' : ''}${old ? ' ' : ''}${phrase}.`
}

/** Sections that fit this patient; a section that already has text always shows. */
export function sectionsForPatient(group, patient = {}, filled = {}) {
  const p = patient || {}
  const dob = p.date_of_birth || p.dob
  const age = p.age != null && p.age !== '' ? Number(p.age) : dob ? (Date.now() - Date.parse(dob)) / 31557600000 : NaN
  const ok = { female: !/^m/i.test(p.gender || '') && !(age < 10), child: age < 13 }
  return CLERKING[group].filter((sec) => !sec.only || ok[sec.only] || filled[sec.key])
}

/** Background that rarely changes, from the newest earlier consultation that has it (null when none). */
export function lastBackground(consultations = []) {
  return consultations.map((c) => {
    const got = parseNotes('history', c.history || c.subjective_notes)
    return Object.fromEntries(['past', 'drugs', 'obs', 'birth', 'family', 'social'].filter((k) => got[k]).map((k) => [k, got[k]]))
  }).find((x) => Object.keys(x).length) || null
}
/** Fills only the empty background boxes. */
export const fillBackground = (history, background) => composeNotes('history', { ...background, ...parseNotes('history', history) })

/** Adds a split note (splitFullNote) to a consultation form without losing what is already typed. */
export const addNoteToForm = (form, note) => ({
  ...form,
  presenting_complaint: appendText(form.presenting_complaint, note.complaint, '; '),
  diagnosis: appendText(form.diagnosis, note.diagnosis, '; '),
  history: composeNotes('history', mergeSections(parseNotes('history', form.history), note.history)),
  examination_findings: composeNotes('exam', mergeSections(parseNotes('exam', form.examination_findings), note.exam)),
  treatment_plan: composeNotes('plan', mergeSections(parseNotes('plan', form.treatment_plan), note.plan)),
})
