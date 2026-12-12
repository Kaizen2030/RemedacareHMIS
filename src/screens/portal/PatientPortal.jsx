// Patient portal (#/portal): sign in with a phone number and an SMS or reception code, then see appointments,
// released results, medicines, immunisations and open bills at every facility that uses the portal; request or
// cancel appointments. Talks only to the patient-portal edge function — no staff access, no direct database access.
//
// v2 adds (every section hides itself if the server does not send its data, so it is safe to deploy the page first):
//   • "Needs your attention" summary (refills, reviews, antenatal visits, vaccines, bills)
//   • Pregnancy card (gestation, EDD, 8-contact ANC schedule, danger signs)          ← record.maternal
//   • Long-term care card (control status, refill date, trends, refill request, home readings) ← record.chronic
//   • Child vaccine schedule (KEPI) for patients under 5
//   • "My profile" tab: photo (needs reception approval), details, change requests, language, SMS reminders
//   • English / Kiswahili
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { addDays, ancSchedule, gestation, immunisationStatus } from '../../utils/maternity'
import { NCD_FIELDS, describeTargets, fieldsFor } from '../../utils/ncd'

const API = `${String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/functions/v1/patient-portal`
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
const TOKEN_KEY = 'rc-portal-token'

const store = {
  get: () => { try { return sessionStorage.getItem(TOKEN_KEY) || '' } catch { return '' } },
  set: (v) => { try { if (v) sessionStorage.setItem(TOKEN_KEY, v); else sessionStorage.removeItem(TOKEN_KEY) } catch { /* private mode */ } },
}

export async function portalCall(action, payload = {}, token = '') {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ action, ...payload }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) { const e = new Error(body.error || 'Something went wrong. Please try again.'); e.status = res.status; throw e }
  return body
}

/* ───────────────────────── words (English / Kiswahili) ───────────────────────── */
// Have a Kiswahili-speaking nurse read the "sw" column once before launch, especially the danger signs.
const T = {
  en: {
    title: 'My health record', signOut: 'Sign out', greeting: 'Welcome', backHome: 'Home', longTerm: 'Long-term', lastSixMonths: 'Last 6 months', profileSummary: 'Photo, contacts', profileUnavailableShort: 'Profile setup needed', profileUnavailable: 'Profile updates are not enabled yet', profileUnavailableHelp: 'This facility needs to deploy the patient portal update before you can change your photo or contact details. Please ask reception for help.', medicinesShort: 'Medicines', refillSoon: 'Refill soon', weekSummary: 'Week {w}', pncShort: 'Postnatal check', upToDate: 'Up to date', recordSections: 'Health record sections', needsAttention: 'need attention', phoneLabel: 'Your mobile number',
    phoneHelp: 'Use the number you gave the hospital. We will send a 6-digit code by SMS.',
    sendCode: 'Send code', sending: 'Sending…', haveCode: 'I have a code from reception', enterPhone: 'Enter your mobile number first.',
    codeFor: 'Code for', signIn: 'Sign in', checking: 'Checking…', otherNumber: 'Use another number or send a new code',
    privateNote: 'Your record is private. Do not share your code with anyone, including hospital staff.',
    loading: 'Loading your record…',
    noRecords: 'No records are linked to this number at facilities using the portal. Ask reception to check your phone number.',
    tabRecord: 'My record', tabProfile: 'My profile', viewSwitch: 'Record or profile',
    attention: 'Needs your attention',
    attRefill: '{c}: your medicine refill is {when}.', attVisit: '{c}: your review visit was due on {date}.',
    attAnc: 'Your antenatal visit was due on {date}. Please come as soon as you can.',
    attVax: 'Vaccines overdue: {n}. Please visit the clinic.', attBill: 'You have an unpaid balance of {amt}.',
    appts: 'Appointments', noAppts: 'No upcoming appointments.', joinVideo: 'Join video visit', cancel: 'Cancel', requestAppt: 'Request an appointment',
    confirmCancel: 'Cancel your appointment on {date}?',
    clinic: 'Clinic or service', clinicPh: 'e.g. Diabetes clinic, Antenatal, Dental', fromDate: 'From which date?', bestTime: 'Best time',
    anyTime: 'Any time', morning: 'Morning', afternoon: 'Afternoon', reasonOpt: 'Reason (optional)', sendRequest: 'Send request',
    results: 'Test results', noResults: 'No results to show yet.', readyAsk: 'Ready — ask your clinician',
    medicines: 'Medicines (last 6 months)', none: 'None.', immunisations: 'Immunisations',
    bills: 'Bills', nothing: 'Nothing to pay.', bill: 'Bill', total: 'total',
    payAt: 'Pay at the cashier at {f}. They can also send an M-Pesa prompt to your phone.',
    emergency: 'For emergencies go to the nearest hospital or call 999 / 112.',
    preg: 'Pregnancy', gestWeeks: '{w} weeks {d} days', ofForty: 'of about 40 weeks', edd: 'Expected delivery', nextVisit: 'Next antenatal visit',
    visitN: 'Visit {n} · around week {w}', dueOn: 'due {date}', missedVisit: 'Missed — please come as soon as you can', allDone: 'All planned visits are done.',
    bring: 'Bring your mother–child health booklet, your ID or SHA card, and any recent test results.',
    danger: 'Go to hospital now if you have:', d1: 'Bleeding from the vagina', d2: 'Severe headache or blurred vision', d3: 'Baby moving much less than usual',
    d4: 'Fever or very bad abdominal pain', d5: 'Swollen face or hands', d6: 'Water breaking before time', d7: 'Fits (convulsions)',
    pnc: 'Postnatal check for you and baby: around {date}.',
    chronic: 'Long-term care', onTarget: 'On target', aboveTarget: 'Above your target', noReading: 'No reading yet',
    nextReview: 'Next review', refill: 'Medicine refill', yourMeds: 'Your medicines', target: 'Your target', lastVisit: 'Last visit', trend: 'Recent readings',
    reqRefill: 'Request refill', refillSent: 'Refill requested', refillNote: 'Note for the pharmacy (optional)', sendRefill: 'Send refill request',
    logReading: 'Add a home reading', saveReading: 'Save reading', readingSaved: 'Reading saved. Your clinician will see it at your next visit.',
    homeNote: 'Home readings help you and your clinician. They do not replace a clinic visit.', enterOne: 'Enter at least one reading.', close: 'Close',
    today: 'today', tomorrow: 'tomorrow', inDays: 'in {n} days', daysAgo: '{n} days ago', overdueBy: 'overdue by {n} days',
    alertBp: 'This reading is very high. Rest for 5 minutes and measure again. If it is still this high, or you have a bad headache, chest pain, blurred vision or weakness, go to the nearest hospital now.',
    alertLow: 'Your sugar is low. If you take diabetes medicine, take sugar or a sweet drink now and check again in 15 minutes. If you feel confused or faint, go to hospital.',
    alertHigh: 'Your sugar is very high. Drink water and contact your clinic today. If you are vomiting, very drowsy or breathing fast, go to hospital now.',
    vaccines: 'Vaccines', vaxGiven: '{a} of {b} given', vaxOverdue: 'Overdue', vaxDue: 'Due now', vaxUpcoming: 'Coming up',
    photo: 'Profile photo', photoPending: 'Waiting for reception to approve', photoRejected: 'Not accepted — please send a clearer photo of your face',
    photoOk: 'Approved', takeSelfie: 'Take a selfie', choosePhoto: 'Choose a photo', removePhoto: 'Remove photo', photoSent: 'Photo sent. Reception will check it.',
    photoConsent: 'Your photo is only used to help this hospital identify you. Reception checks it before it is shown.', photoRemoved: 'Photo removed.',
    details: 'My details', name: 'Name', patientNo: 'Patient number', dob: 'Date of birth', sex: 'Sex', phone: 'Mobile number',
    phoneChange: 'To change the number you sign in with, visit reception.', bloodGroup: 'Blood group', allergies: 'Allergies',
    contact: 'Contact and next of kin', altPhone: 'Alternative phone', address: 'Address', nokName: 'Next of kin name', nokPhone: 'Next of kin phone', nokRel: 'Relationship',
    reqChange: 'Request change', changeSent: 'Request sent. Reception will confirm the change.', changePending: 'A change is waiting for reception to confirm.', noChange: 'Change something first.',
    prefs: 'Settings', language: 'Language', smsRem: 'Send me SMS reminders (visits, refills, clinic days)', saved: 'Saved.',
    issue: 'Something wrong in my record?', issuePh: 'Tell us what is wrong (for example an allergy or a wrong detail)', sendIssue: 'Send to the clinic', issueSent: 'Thank you. The clinic will review this.',
    notRecorded: 'Not recorded',
  },
  sw: {
    title: 'Rekodi yangu ya afya', signOut: 'Toka', greeting: 'Karibu', backHome: 'Mwanzo', longTerm: 'Muda mrefu', lastSixMonths: 'Miezi 6 iliyopita', profileSummary: 'Picha, mawasiliano', profileUnavailableShort: 'Wasifu unahitaji kuwekwa', profileUnavailable: 'Marekebisho ya wasifu bado hayajawashwa', profileUnavailableHelp: 'Hospitali hii inahitaji kusasisha mfumo wa tovuti ya wagonjwa kabla ya kubadilisha picha au mawasiliano yako. Tafadhali omba msaada mapokezi.', medicinesShort: 'Dawa', refillSoon: 'Omba dawa tena', weekSummary: 'Wiki ya {w}', pncShort: 'Kliniki baada ya kujifungua', upToDate: 'Sawa', recordSections: 'Sehemu za rekodi ya afya', needsAttention: 'vinahitaji umakini', phoneLabel: 'Namba yako ya simu',
    phoneHelp: 'Tumia namba uliyoipa hospitali. Tutakutumia nambari ya siri ya tarakimu 6 kwa SMS.',
    sendCode: 'Tuma nambari', sending: 'Inatuma…', haveCode: 'Nina nambari kutoka mapokezi', enterPhone: 'Weka namba yako ya simu kwanza.',
    codeFor: 'Nambari ya', signIn: 'Ingia', checking: 'Inakagua…', otherNumber: 'Tumia namba nyingine au tuma nambari mpya',
    privateNote: 'Rekodi yako ni siri. Usimpe mtu yeyote nambari yako, hata wafanyakazi wa hospitali.',
    loading: 'Inapakia rekodi yako…',
    noRecords: 'Hakuna rekodi zilizounganishwa na namba hii. Waulize mapokezi wakague namba yako ya simu.',
    tabRecord: 'Rekodi yangu', tabProfile: 'Taarifa zangu', viewSwitch: 'Rekodi au taarifa',
    attention: 'Yanahitaji umakini wako',
    attRefill: '{c}: kuongezewa dawa kunahitajika {when}.', attVisit: '{c}: ulitakiwa kurudi kliniki tarehe {date}.',
    attAnc: 'Ulitakiwa kuhudhuria kliniki ya wajawazito tarehe {date}. Tafadhali njoo mapema.',
    attVax: 'Chanjo zilizochelewa: {n}. Tafadhali tembelea kliniki.', attBill: 'Una deni la {amt}.',
    appts: 'Miadi', noAppts: 'Hakuna miadi ijayo.', joinVideo: 'Jiunge na ziara ya video', cancel: 'Ghairi', requestAppt: 'Omba miadi',
    confirmCancel: 'Ghairi miadi yako ya {date}?',
    clinic: 'Kliniki au huduma', clinicPh: 'mf. Kliniki ya kisukari, Wajawazito, Meno', fromDate: 'Kuanzia tarehe gani?', bestTime: 'Wakati mzuri',
    anyTime: 'Wakati wowote', morning: 'Asubuhi', afternoon: 'Mchana', reasonOpt: 'Sababu (si lazima)', sendRequest: 'Tuma ombi',
    results: 'Matokeo ya vipimo', noResults: 'Hakuna matokeo bado.', readyAsk: 'Tayari — muulize daktari wako',
    medicines: 'Dawa (miezi 6 iliyopita)', none: 'Hakuna.', immunisations: 'Chanjo',
    bills: 'Bili', nothing: 'Hakuna cha kulipa.', bill: 'Bili', total: 'jumla',
    payAt: 'Lipa kwa keshia wa {f}. Wanaweza pia kutuma ombi la M-Pesa kwenye simu yako.',
    emergency: 'Kwa dharura nenda hospitali iliyo karibu au piga 999 / 112.',
    preg: 'Ujauzito', gestWeeks: 'wiki {w} siku {d}', ofForty: 'kati ya wiki 40 hivi', edd: 'Tarehe ya kujifungua', nextVisit: 'Kliniki ijayo ya wajawazito',
    visitN: 'Ziara ya {n} · karibu wiki {w}', dueOn: 'tarehe {date}', missedVisit: 'Imechelewa — tafadhali njoo mapema', allDone: 'Ziara zote zilizopangwa zimekamilika.',
    bring: 'Leta kitabu chako cha afya ya mama na mtoto, kitambulisho au kadi ya SHA, na matokeo ya vipimo vya hivi karibuni.',
    danger: 'Nenda hospitali mara moja ukiwa na:', d1: 'Kutokwa na damu ukeni', d2: 'Maumivu makali ya kichwa au kutoona vizuri', d3: 'Mtoto kucheza tumboni kidogo kuliko kawaida',
    d4: 'Homa au maumivu makali ya tumbo', d5: 'Uvimbe usoni au mikononi', d6: 'Maji kutoka ukeni kabla ya wakati', d7: 'Degedege',
    pnc: 'Kliniki ya baada ya kujifungua kwako na mtoto: karibu {date}.',
    chronic: 'Matibabu ya muda mrefu', onTarget: 'Iko kwenye lengo', aboveTarget: 'Juu ya lengo lako', noReading: 'Hakuna kipimo bado',
    nextReview: 'Mapitio yajayo', refill: 'Kuongezewa dawa', yourMeds: 'Dawa zako', target: 'Lengo lako', lastVisit: 'Ziara ya mwisho', trend: 'Vipimo vya karibuni',
    reqRefill: 'Omba dawa zaidi', refillSent: 'Ombi limetumwa', refillNote: 'Ujumbe kwa famasia (si lazima)', sendRefill: 'Tuma ombi la dawa',
    logReading: 'Ongeza kipimo cha nyumbani', saveReading: 'Hifadhi kipimo', readingSaved: 'Kipimo kimehifadhiwa. Daktari wako ataona ziara ijayo.',
    homeNote: 'Vipimo vya nyumbani vinakusaidia wewe na daktari wako. Havichukui nafasi ya kwenda kliniki.', enterOne: 'Weka angalau kipimo kimoja.', close: 'Funga',
    today: 'leo', tomorrow: 'kesho', inDays: 'baada ya siku {n}', daysAgo: 'siku {n} zilizopita', overdueBy: 'imechelewa siku {n}',
    alertBp: 'Kipimo hiki ni cha juu sana. Pumzika dakika 5 kisha pima tena. Ikiwa bado ni juu hivi, au una maumivu makali ya kichwa, maumivu ya kifua, kutoona vizuri au udhaifu, nenda hospitali iliyo karibu sasa.',
    alertLow: 'Sukari yako iko chini. Ikiwa unatumia dawa za kisukari, kunywa kinywaji chenye sukari sasa na pima tena baada ya dakika 15. Ukihisi kuchanganyikiwa au kuzimia, nenda hospitali.',
    alertHigh: 'Sukari yako iko juu sana. Kunywa maji na wasiliana na kliniki yako leo. Ukitapika, una usingizi mzito au unapumua haraka, nenda hospitali sasa.',
    vaccines: 'Chanjo', vaxGiven: '{a} kati ya {b} zimetolewa', vaxOverdue: 'Imechelewa', vaxDue: 'Inatakiwa sasa', vaxUpcoming: 'Inayokuja',
    photo: 'Picha ya wasifu', photoPending: 'Inasubiri mapokezi kuidhinisha', photoRejected: 'Haikukubaliwa — tafadhali tuma picha ya uso iliyo wazi zaidi',
    photoOk: 'Imeidhinishwa', takeSelfie: 'Piga selfie', choosePhoto: 'Chagua picha', removePhoto: 'Futa picha', photoSent: 'Picha imetumwa. Mapokezi wataikagua.',
    photoConsent: 'Picha yako hutumiwa tu kusaidia hospitali hii kukutambua. Mapokezi huikagua kabla ya kuonyeshwa.', photoRemoved: 'Picha imefutwa.',
    details: 'Taarifa zangu', name: 'Jina', patientNo: 'Namba ya mgonjwa', dob: 'Tarehe ya kuzaliwa', sex: 'Jinsia', phone: 'Namba ya simu',
    phoneChange: 'Kubadilisha namba unayotumia kuingia, tembelea mapokezi.', bloodGroup: 'Kundi la damu', allergies: 'Mzio',
    contact: 'Mawasiliano na ndugu wa karibu', altPhone: 'Simu mbadala', address: 'Anwani', nokName: 'Jina la ndugu wa karibu', nokPhone: 'Simu ya ndugu wa karibu', nokRel: 'Uhusiano',
    reqChange: 'Omba mabadiliko', changeSent: 'Ombi limetumwa. Mapokezi watathibitisha mabadiliko.', changePending: 'Mabadiliko yanasubiri mapokezi kuthibitisha.', noChange: 'Badilisha kitu kwanza.',
    prefs: 'Mipangilio', language: 'Lugha', smsRem: 'Nitumie vikumbusho kwa SMS (ziara, dawa, siku za kliniki)', saved: 'Imehifadhiwa.',
    issue: 'Kuna kitu kisicho sahihi kwenye rekodi yangu?', issuePh: 'Tuambie kosa ni nini (mfano mzio au taarifa isiyo sahihi)', sendIssue: 'Tuma kwa kliniki', issueSent: 'Asante. Kliniki itakagua.',
    notRecorded: 'Haijarekodiwa',
  },
}
const fill = (str, vars = {}) => String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''))
const LangCtx = createContext((k, v) => fill(T.en[k] ?? k, v))
const useT = () => useContext(LangCtx)

/* ───────────────────────── look ───────────────────────── */
const C = { brand: '#0F6E56', brandL: '#E1F5EE', text: '#101828', sub: '#667085', border: '#E4E7EC', bg: '#F4F7F6', danger: '#B42318', dangerL: '#FEF3F2', warnL: '#FFFAEB', warn: '#B54708', blueL: '#EFF8FF', blue: '#175CD3' }
const s = {
  page: { width: '100%', height: '100%', minHeight: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehaviorY: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y', background: C.bg, fontFamily: 'Inter, system-ui, Arial, sans-serif', color: C.text, padding: 16, paddingBottom: 28, boxSizing: 'border-box' },
  wrap: { maxWidth: 640, margin: '0 auto' },
  card: { background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 12 },
  h2: { fontSize: 13, textTransform: 'uppercase', letterSpacing: '.05em', color: C.sub, margin: '0 0 10px' },
  input: { width: '100%', boxSizing: 'border-box', padding: '12px 14px', fontSize: 16, border: `1px solid ${C.border}`, borderRadius: 10, background: '#fff', color: C.text },
  btn: { width: '100%', padding: '13px 16px', fontSize: 15, fontWeight: 700, border: 'none', borderRadius: 10, background: C.brand, color: '#fff', cursor: 'pointer' },
  btnL: { width: '100%', padding: '13px 16px', fontSize: 15, fontWeight: 700, border: 'none', borderRadius: 10, background: C.brandL, color: C.brand, cursor: 'pointer' },
  link: { background: 'none', border: 'none', color: C.brand, fontWeight: 600, cursor: 'pointer', padding: 0, fontSize: 14 },
  row: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid #F2F4F7', fontSize: 14 },
  label: { display: 'block', fontSize: 13, fontWeight: 600, margin: '10px 0 6px' },
  sub: { color: C.sub, fontSize: 13 },
  err: { background: C.dangerL, color: C.danger, padding: '10px 12px', borderRadius: 10, fontSize: 14, marginBottom: 12 },
  ok: { background: C.brandL, color: C.brand, padding: '10px 12px', borderRadius: 10, fontSize: 14, marginBottom: 12 },
}
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const kes = (n) => `KES ${Number(n || 0).toLocaleString('en-KE')}`
const dayKey = (v) => String(v).slice(0, 10)
const daysUntil = (v) => Math.round((new Date(`${dayKey(v)}T12:00:00`).getTime() - new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00`).getTime()) / 86400000)
function whenLabel(t, v) {
  const d = daysUntil(v)
  if (d === 0) return t('today')
  if (d === 1) return t('tomorrow')
  if (d > 1) return t('inDays', { n: d })
  return t('overdueBy', { n: -d })
}

function Pill({ tone = 'gray', children }) {
  const m = { green: [C.brandL, C.brand], amber: [C.warnL, C.warn], gray: ['#F2F4F7', '#475467'], blue: [C.blueL, C.blue], red: [C.dangerL, C.danger] }[tone]
  return <span style={{ background: m[0], color: m[1], borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>
}

function Avatar({ url, name, size = 44 }) {
  const initials = String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
  if (url && /^https:\/\//.test(url)) return <img src={url} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,.7)' }} />
  return <div aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', background: C.brandL, color: C.brand, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.38, flexShrink: 0 }}>{initials}</div>
}

function Spark({ values, label }) {
  if (values.length < 2) return null
  const w = 120, h = 34, lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 8) + 4, h - 4 - ((v - lo) / span) * (h - 8)])
  const last = pts[pts.length - 1]
  return (
    <svg role="img" aria-label={`${label}: ${values.join(', ')}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <polyline fill="none" stroke={C.brand} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts.map((p) => p.join(',')).join(' ')} />
      <circle cx={last[0]} cy={last[1]} r="3.5" fill={C.brand} />
    </svg>
  )
}

/* ───────────────────────── pure helpers (exported for tests) ───────────────────────── */
/** Safety-net message for a reading a patient types in at home. Returns 'bp' | 'low' | 'high' | ''. */
export function readingAlert(v = {}) {
  const n = (k) => (v[k] === '' || v[k] === null || v[k] === undefined || Number.isNaN(Number(v[k])) ? null : Number(v[k]))
  const sys = n('bp_sys'), dia = n('bp_dia')
  if ((sys !== null && sys >= 180) || (dia !== null && dia >= 120)) return 'bp'
  for (const k of ['fbs', 'rbs']) { const g = n(k); if (g !== null && g < 4) return 'low' }
  for (const k of ['fbs', 'rbs']) { const g = n(k); if (g !== null && g >= 20) return 'high' }
  return ''
}

const TREND_KEYS = ['bp_sys', 'hba1c', 'fbs', 'rbs', 'peak_flow', 'act_score', 'weight_kg']
const HOME_KEYS = ['bp_sys', 'bp_dia', 'fbs', 'rbs', 'weight_kg', 'peak_flow']
const ageYears = (dob) => (dob ? (Date.now() - new Date(`${dayKey(dob)}T12:00:00`).getTime()) / (365.25 * 86400000) : null)

function pregnancySchedule(p) {
  const lmp = p.lmp || (p.edd ? addDays(p.edd, -280) : null)
  return lmp ? ancSchedule(lmp, p.contacts || []) : []
}
function vaccineSchedule(r) {
  const dob = r.profile?.dob
  const a = ageYears(dob)
  if (a === null || a >= 5) return []
  return immunisationStatus(dob, (r.immunisations || []).map((m) => ({ vaccine: m.vaccine, given_on: m.date })))
}

export function attentionItems(r, t) {
  const out = []
  for (const c of r.chronic?.conditions || []) {
    if (c.refill_due && daysUntil(c.refill_due) <= 7) out.push(t('attRefill', { c: c.label, when: whenLabel(t, c.refill_due) }))
    if (c.next_visit_due && daysUntil(c.next_visit_due) < 0) out.push(t('attVisit', { c: c.label, date: fmtDate(c.next_visit_due) }))
  }
  const preg = r.maternal?.pregnancy
  if (preg) {
    const missed = pregnancySchedule(preg).find((x) => x.state === 'missed')
    if (missed) out.push(t('attAnc', { date: fmtDate(missed.due) }))
  }
  const vax = vaccineSchedule(r).filter((v) => v.state === 'overdue')
  if (vax.length) out.push(t('attVax', { n: vax.length }))
  const owing = (r.bills || []).reduce((a, b) => a + Number(b.balance || 0), 0)
  if (owing > 0) out.push(t('attBill', { amt: kes(owing) }))
  return out
}

async function compressPhoto(file, size = 480) {
  let bmp
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch {
    bmp = await new Promise((res, rej) => {
      const img = new Image(); const u = URL.createObjectURL(file)
      img.onload = () => { URL.revokeObjectURL(u); res(img) }
      img.onerror = () => rej(new Error('That file is not a picture we can read.'))
      img.src = u
    })
  }
  const w = bmp.width, h = bmp.height, side = Math.min(w, h)
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size
  canvas.getContext('2d').drawImage(bmp, (w - side) / 2, (h - side) / 2, side, side, 0, 0, size, size)
  for (const q of [0.82, 0.7, 0.6, 0.5]) { const url = canvas.toDataURL('image/jpeg', q); if (url.length * 0.75 < 150000) return url }
  throw new Error('That photo is too large. Try another picture.')
}

/* ───────────────────────── page chrome ───────────────────────── */
function LangSwitch({ lang, setLang }) {
  return (
    <div role="group" aria-label="Language" style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginBottom: 8 }}>
      {[['en', 'English'], ['sw', 'Kiswahili']].map(([k, l]) => (
        <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)}
          style={{ ...s.link, padding: '4px 10px', borderRadius: 999, border: `1px solid ${lang === k ? C.brand : C.border}`, background: lang === k ? C.brandL : '#fff', fontSize: 13 }}>{l}</button>
      ))}
    </div>
  )
}

function Header({ onSignOut, record }) {
  const t = useT()
  return (
    <div style={{ ...s.card, background: C.brand, color: '#fff', border: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        {record && <Avatar url={record.profile?.photo_url} name={record.patient.name} size={48} />}
        <div style={{ minWidth: 0 }}>
          {record ? <>
            <div style={{ fontSize: 11, opacity: 0.85 }}>{t('greeting')}</div>
            <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>{record.patient.name}</div>
            <div style={{ fontSize: 11, opacity: 0.85 }}>{record.patient.facility}</div>
          </> : <>
            <div style={{ fontSize: 12, opacity: 0.85 }}>RemedacareHMS</div>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{t('title')}</div>
          </>}
        </div>
      </div>
      {onSignOut && <button type="button" onClick={onSignOut} style={{ ...s.link, color: '#fff', border: '1px solid rgba(255,255,255,.6)', borderRadius: 8, padding: '6px 10px', flexShrink: 0 }}>{t('signOut')}</button>}
    </div>
  )
}

function SignIn({ onSignedIn }) {
  const t = useT()
  const [step, setStep] = useState('phone')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  async function sendCode(e) {
    e.preventDefault(); setErr(''); setMsg(''); setBusy(true)
    try { const r = await portalCall('request_code', { phone }); setMsg(r.message); setStep('code') } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  async function verify(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { const r = await portalCall('verify', { phone, code }); store.set(r.token); onSignedIn(r.token) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <div style={s.card}>
      {err && <div role="alert" style={s.err}>{err}</div>}
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      {step === 'phone' ? (
        <form onSubmit={sendCode}>
          <label style={s.label} htmlFor="pp-phone">{t('phoneLabel')}</label>
          <input id="pp-phone" style={s.input} type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <p style={s.sub}>{t('phoneHelp')}</p>
          <button type="submit" style={s.btn} disabled={busy}>{busy ? t('sending') : t('sendCode')}</button>
          <p style={{ ...s.sub, textAlign: 'center', marginTop: 14 }}><button type="button" style={s.link} onClick={() => { if (phone) setStep('code'); else setErr(t('enterPhone')) }}>{t('haveCode')}</button></p>
        </form>
      ) : (
        <form onSubmit={verify}>
          <label style={s.label} htmlFor="pp-code">{t('codeFor')} {phone}</label>
          <input id="pp-code" style={{ ...s.input, letterSpacing: '.3em', fontSize: 22, textAlign: 'center' }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          <button type="submit" style={{ ...s.btn, marginTop: 12 }} disabled={busy || code.length !== 6}>{busy ? t('checking') : t('signIn')}</button>
          <p style={{ ...s.sub, textAlign: 'center', marginTop: 14 }}><button type="button" style={s.link} onClick={() => { setStep('phone'); setCode(''); setMsg('') }}>{t('otherNumber')}</button></p>
        </form>
      )}
      <p style={{ ...s.sub, marginTop: 16 }}>{t('privateNote')}</p>
    </div>
  )
}

/* ───────────────────────── record sections ───────────────────────── */
function RequestForm({ record, token, onDone }) {
  const t = useT()
  const [f, setF] = useState({ department: '', earliest_date: '', preferred_times: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('')
    try { const r = await portalCall('request_appointment', { patient_id: record.patient.id, ...f }, token); onDone(r.message) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <form onSubmit={submit} style={{ marginTop: 8 }}>
      {err && <div role="alert" style={s.err}>{err}</div>}
      <label style={s.label} htmlFor="rq-dept">{t('clinic')}</label>
      <input id="rq-dept" style={s.input} placeholder={t('clinicPh')} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} />
      <label style={s.label} htmlFor="rq-date">{t('fromDate')}</label>
      <input id="rq-date" style={s.input} type="date" min={new Date().toISOString().slice(0, 10)} value={f.earliest_date} onChange={(e) => setF({ ...f, earliest_date: e.target.value })} />
      <label style={s.label} htmlFor="rq-time">{t('bestTime')}</label>
      <select id="rq-time" style={s.input} value={f.preferred_times} onChange={(e) => setF({ ...f, preferred_times: e.target.value })}>
        <option value="">{t('anyTime')}</option><option value="Morning">{t('morning')}</option><option value="Afternoon">{t('afternoon')}</option>
      </select>
      <label style={s.label} htmlFor="rq-why">{t('reasonOpt')}</label>
      <input id="rq-why" style={s.input} maxLength={200} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      <button type="submit" style={{ ...s.btn, marginTop: 12 }} disabled={busy}>{busy ? t('sending') : t('sendRequest')}</button>
    </form>
  )
}

function PregnancyCard({ maternal }) {
  const t = useT()
  const p = maternal.pregnancy
  const lmp = p?.lmp || (p?.edd ? addDays(p.edd, -280) : null)
  const g = lmp ? gestation(lmp) : null
  const sched = p ? pregnancySchedule(p) : []
  const next = sched.find((x) => x.state !== 'done')
  const pnc = maternal.postnatal?.delivered_on ? addDays(maternal.postnatal.delivered_on, 42) : null
  if (!p && !pnc) return null
  return (
    <section style={s.card} aria-label={t('preg')}>
      <h2 style={s.h2}>{t('preg')}</h2>
      {p && <>
        {g && <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{t('gestWeeks', { w: g.weeks, d: g.days })}</div>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={40} aria-valuenow={Math.min(g.weeks, 40)} aria-label={t('preg')} style={{ height: 8, background: '#F2F4F7', borderRadius: 99, margin: '8px 0 4px', overflow: 'hidden' }}>
            <div style={{ width: `${Math.min(100, (g.weeks / 40) * 100)}%`, height: '100%', background: C.brand }} />
          </div>
          <div style={s.sub}>{t('ofForty')}</div>
        </div>}
        <div style={s.row}><span>{t('edd')}</span><b>{fmtDate(p.edd || addDays(lmp, 280))}</b></div>
        <div style={s.row}>
          <div>
            <div style={{ fontWeight: 700 }}>{t('nextVisit')}</div>
            {next ? <div style={s.sub}>{t('visitN', { n: next.contact, w: next.week })}</div> : <div style={s.sub}>{t('allDone')}</div>}
          </div>
          {next && <div style={{ textAlign: 'right' }}>{next.state === 'missed' ? <Pill tone="amber">{t('missedVisit')}</Pill> : <b>{t('dueOn', { date: fmtDate(next.due) })}</b>}</div>}
        </div>
        <p style={{ ...s.sub, margin: '10px 0' }}>{t('bring')}</p>
        <div role="note" style={{ background: C.dangerL, borderRadius: 10, padding: '10px 12px', fontSize: 14 }}>
          <div style={{ fontWeight: 700, color: C.danger, marginBottom: 4 }}>{t('danger')}</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'].map((k) => <li key={k}>{t(k)}</li>)}</ul>
        </div>
      </>}
      {pnc && <p style={{ margin: p ? '12px 0 0' : 0 }}>{t('pnc', { date: fmtDate(pnc) })}</p>}
    </section>
  )
}

function ReadingForm({ condition, record, token, onDone }) {
  const t = useT()
  const keys = fieldsFor(condition.code).filter((k) => HOME_KEYS.includes(k))
  const [v, setV] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [alert, setAlert] = useState('')
  async function submit(e) {
    e.preventDefault(); setErr('')
    const values = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && !Number.isNaN(Number(x))).map(([k, x]) => [k, Number(x)]))
    if (!Object.keys(values).length) { setErr(t('enterOne')); return }
    setBusy(true)
    try { await portalCall('log_reading', { patient_id: record.patient.id, enrolment_id: condition.id, values }, token); setAlert(readingAlert(values)); setV({}); onDone(t('readingSaved')) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <form onSubmit={submit} style={{ marginTop: 10, background: '#F9FAFB', borderRadius: 10, padding: 12 }}>
      {err && <div role="alert" style={s.err}>{err}</div>}
      {alert && <div role="alert" style={{ ...s.err, fontWeight: 600 }}>{t(alert === 'bp' ? 'alertBp' : alert === 'low' ? 'alertLow' : 'alertHigh')}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
        {keys.map((k) => (
          <div key={k}>
            <label style={{ ...s.label, marginTop: 0 }} htmlFor={`rd-${condition.id}-${k}`}>{NCD_FIELDS[k].label} <span style={s.sub}>({NCD_FIELDS[k].unit})</span></label>
            <input id={`rd-${condition.id}-${k}`} style={s.input} type="number" inputMode="decimal" step={NCD_FIELDS[k].step} min="0" value={v[k] ?? ''} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <p style={s.sub}>{t('homeNote')}</p>
      <button type="submit" style={s.btn} disabled={busy}>{busy ? t('sending') : t('saveReading')}</button>
    </form>
  )
}

function RefillForm({ condition, record, token, onDone }) {
  const t = useT()
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('')
    try { const r = await portalCall('request_refill', { patient_id: record.patient.id, enrolment_id: condition.id, note }, token); onDone(r.message || t('refillSent')) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <form onSubmit={submit} style={{ marginTop: 10 }}>
      {err && <div role="alert" style={s.err}>{err}</div>}
      <label style={{ ...s.label, marginTop: 0 }} htmlFor={`rf-${condition.id}`}>{t('refillNote')}</label>
      <input id={`rf-${condition.id}`} style={s.input} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
      <button type="submit" style={{ ...s.btn, marginTop: 10 }} disabled={busy}>{busy ? t('sending') : t('sendRefill')}</button>
    </form>
  )
}

function ConditionBlock({ condition: c, record, token, onDone }) {
  const t = useT()
  const [panel, setPanel] = useState('')
  const status = c.control_status === 'controlled' ? ['green', t('onTarget')] : c.control_status === 'uncontrolled' ? ['amber', t('aboveTarget')] : ['gray', t('noReading')]
  const visits = c.visits || []
  const last = visits[visits.length - 1]
  const trendKeys = TREND_KEYS.filter((k) => visits.filter((x) => x[k] !== null && x[k] !== undefined).length >= 2).slice(0, 2)
  const lastBits = last ? [
    last.bp_sys && last.bp_dia ? `BP ${last.bp_sys}/${last.bp_dia} mmHg` : '',
    ...['hba1c', 'fbs', 'rbs', 'peak_flow', 'act_score', 'weight_kg'].filter((k) => last[k] !== null && last[k] !== undefined).slice(0, 2).map((k) => `${NCD_FIELDS[k].label} ${last[k]}${NCD_FIELDS[k].unit ? ` ${NCD_FIELDS[k].unit.split(' ')[0]}` : ''}`),
  ].filter(Boolean) : []
  const targetText = describeTargets(c.targets || {})
  return (
    <div style={{ padding: '12px 0', borderTop: `1px solid ${C.border}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>{c.label}</div>
        <Pill tone={status[0]}>{status[1]}</Pill>
      </div>
      {c.next_visit_due && <div style={s.row}><span>{t('nextReview')}</span><span style={{ textAlign: 'right' }}><b>{fmtDate(c.next_visit_due)}</b><div style={s.sub}>{whenLabel(t, c.next_visit_due)}</div></span></div>}
      {c.refill_due && <div style={s.row}><span>{t('refill')}</span><span style={{ textAlign: 'right' }}><b>{fmtDate(c.refill_due)}</b><div style={{ ...s.sub, color: daysUntil(c.refill_due) <= 3 ? C.warn : C.sub }}>{whenLabel(t, c.refill_due)}</div></span></div>}
      {c.medications && <div style={s.row}><span>{t('yourMeds')}</span><span style={{ textAlign: 'right', maxWidth: '65%' }}>{c.medications}</span></div>}
      {targetText && <div style={{ ...s.sub, marginTop: 8 }}>{t('target')}: {targetText}</div>}
      {lastBits.length > 0 && <div style={{ ...s.sub, marginTop: 4 }}>{t('lastVisit')} ({fmtDate(last.visit_date)}): {lastBits.join(' · ')}</div>}
      {trendKeys.length > 0 && (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 8 }}>
          {trendKeys.map((k) => <div key={k}><div style={s.sub}>{NCD_FIELDS[k].label}</div><Spark values={visits.map((x) => x[k]).filter((x) => x !== null && x !== undefined).map(Number)} label={NCD_FIELDS[k].label} /></div>)}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        {c.can_request_refill !== false && (c.pending_refill
          ? <Pill tone="blue">{t('refillSent')}</Pill>
          : <button type="button" style={{ ...s.btnL, width: 'auto', flex: '1 1 150px' }} onClick={() => setPanel(panel === 'refill' ? '' : 'refill')}>{t('reqRefill')}</button>)}
        {record.patient.can_log_readings && <button type="button" style={{ ...s.btnL, width: 'auto', flex: '1 1 150px' }} onClick={() => setPanel(panel === 'reading' ? '' : 'reading')}>{t('logReading')}</button>}
      </div>
      {panel === 'refill' && <RefillForm condition={c} record={record} token={token} onDone={(m) => { setPanel(''); onDone(m) }} />}
      {panel === 'reading' && <ReadingForm condition={c} record={record} token={token} onDone={onDone} />}
    </div>
  )
}

function VaccineCard({ schedule }) {
  const t = useT()
  if (!schedule.length) return null
  const given = schedule.filter((v) => v.state === 'given').length
  const todo = schedule.filter((v) => ['overdue', 'due', 'upcoming'].includes(v.state) && !v.optional).slice(0, 4)
  if (!todo.length && given === 0) return null
  const tone = { overdue: 'amber', due: 'blue', upcoming: 'gray' }
  const word = { overdue: t('vaxOverdue'), due: t('vaxDue'), upcoming: t('vaxUpcoming') }
  return (
    <section style={s.card} aria-label={t('vaccines')}>
      <h2 style={s.h2}>{t('vaccines')} · {t('vaxGiven', { a: given, b: schedule.filter((v) => !v.optional).length })}</h2>
      {todo.map((v) => <div key={v.code} style={s.row}><div><div style={{ fontWeight: 600 }}>{v.label}</div><div style={s.sub}>{fmtDate(v.due)}</div></div><Pill tone={tone[v.state]}>{word[v.state]}</Pill></div>)}
    </section>
  )
}

function TileIcon({ kind }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const shapes = {
    appointments: <><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17"/></>,
    results: <><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M8 15h8"/></>,
    medicines: <><path d="m4.8 15.2 6.4-9a4 4 0 0 1 6.5 4.7l-6.4 9a4 4 0 0 1-6.5-4.7Z"/><path d="m8.1 11.4 6.5 4.7"/></>,
    pregnancy: <><path d="M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11Z"/><path d="M12 10v6M9 13h6"/></>,
    chronic: <><path d="M3 12h4l3-7 4 14 3-7h4"/></>,
    vaccines: <><path d="m4 17 9-9 4 4-9 9H4v-4Z"/><path d="m12 9 3-3 4 4-3 3M6 15l3 3"/></>,
    bills: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></>,
    profile: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" {...common}>{shapes[kind] || shapes.profile}</svg>
}

function Record({ record, token, reload, onProfile }) {
  const t = useT()
  const [page, setPage] = useState('home')
  const [medicineTab, setMedicineTab] = useState(record.chronic?.conditions?.length ? 'long' : 'recent')
  const [showRequest, setShowRequest] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const r = record
  const attention = attentionItems(r, t)
  const schedule = vaccineSchedule(r)
  const chronic = r.chronic?.conditions || []
  const dueBills = r.bills.reduce((sum, bill) => sum + Number(bill.balance || 0), 0)

  const tiles = [
    { id: 'appointments', label: t('appts'), icon: 'appointments', detail: r.appointments.length ? fmtDate(r.appointments[0].date) : t('noAppts'), badge: r.appointments.length || '' },
    { id: 'results', label: t('results'), icon: 'results', detail: r.results.length ? `${r.results.length} ${t('results').toLowerCase()}` : t('noResults'), badge: r.results.length || '' },
    { id: 'medicines', label: t('medicinesShort'), icon: 'medicines', detail: chronic.some((c) => c.refill_due && daysUntil(c.refill_due) <= 7) ? t('refillSoon') : t('yourMeds'), badge: chronic.filter((c) => c.refill_due && daysUntil(c.refill_due) <= 7).length || '' },
    ...(r.maternal ? [{ id: 'pregnancy', label: t('preg'), icon: 'pregnancy', detail: r.maternal.pregnancy ? (() => { const lmp = r.maternal.pregnancy.lmp || (r.maternal.pregnancy.edd ? addDays(r.maternal.pregnancy.edd, -280) : null); const g = lmp ? gestation(lmp) : null; return g ? t('weekSummary', { w: g.weeks }) : t('nextVisit') })() : t('pncShort') }] : []),
    ...(chronic.length ? [{ id: 'chronic', label: t('chronic'), icon: 'chronic', detail: chronic[0].control_status === 'controlled' ? t('onTarget') : chronic[0].control_status === 'uncontrolled' ? t('aboveTarget') : t('nextReview') }] : []),
    ...(schedule.length ? [{ id: 'vaccines', label: t('vaccines'), icon: 'vaccines', detail: schedule.some((v) => v.state === 'overdue') ? t('vaxOverdue') : t('upToDate'), badge: schedule.filter((v) => v.state === 'overdue').length || '' }] : []),
    { id: 'bills', label: t('bills'), icon: 'bills', detail: dueBills > 0 ? kes(dueBills) : t('nothing'), badge: dueBills > 0 ? '!' : '' },
    { id: 'profile', label: t('tabProfile'), icon: 'profile', detail: r.profile ? t('profileSummary') : t('profileUnavailableShort') },
  ]
  const selected = tiles.find((tile) => tile.id === page)
  const done = (m) => { setMsg(m); reload() }
  async function cancel(a) {
    if (!window.confirm(t('confirmCancel', { date: fmtDate(a.date) }))) return
    setErr('')
    try { const x = await portalCall('cancel_appointment', { patient_id: r.patient.id, appointment_id: a.id }, token); setMsg(x.message); reload() } catch (e) { setErr(e.message) }
  }

  return (
    <>
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      {err && <div role="alert" style={s.err}>{err}</div>}
      {page === 'home' ? <>
        {attention.length > 0 && <section style={{ ...s.card, background: C.warnL, borderColor: '#FEDF89', padding: '12px 14px' }} aria-label={t('attention')}>
          <div style={{ color: C.warn, fontSize: 13, fontWeight: 800, marginBottom: 4 }}>{attention.length} {t('attention')}</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>{attention.slice(0, 2).map((a, i) => <li key={i} style={{ margin: '2px 0' }}>{a}</li>)}</ul>
        </section>}
        <nav aria-label={t('recordSections')} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {tiles.map((tile) => <button key={tile.id} type="button" onClick={() => tile.id === 'profile' ? onProfile() : setPage(tile.id)}
            style={{ position: 'relative', minHeight: 82, padding: '10px 5px 8px', border: `1px solid ${C.border}`, borderRadius: 13, background: '#fff', color: C.brand, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, boxShadow: '0 1px 2px rgba(16,24,40,.04)' }}>
            {tile.badge && <span aria-label={`${tile.badge} ${t('needsAttention')}`} style={{ position: 'absolute', right: 6, top: 5, minWidth: 17, height: 17, padding: '0 4px', borderRadius: 99, background: C.warnL, color: C.warn, fontSize: 10, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{tile.badge}</span>}
            <TileIcon kind={tile.icon} />
            <span style={{ color: C.text, fontWeight: 750, fontSize: 11, lineHeight: 1.2, textAlign: 'center' }}>{tile.label}</span>
            <span style={{ color: C.sub, fontSize: 10, lineHeight: 1.2, textAlign: 'center', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tile.detail}</span>
          </button>)}
        </nav>
      </> : <>
        <div style={{ ...s.card, background: C.brand, color: '#fff', border: 0, display: 'flex', alignItems: 'center', gap: 8, padding: 10, marginBottom: 8 }}>
          <button type="button" aria-label={t('backHome')} onClick={() => setPage('home')} style={{ width: 34, height: 34, borderRadius: 9, border: '1px solid rgba(255,255,255,.55)', background: 'transparent', color: '#fff', fontSize: 24, lineHeight: 1, cursor: 'pointer' }}>‹</button>
          <h2 style={{ margin: 0, color: '#fff', fontSize: 17 }}>{selected?.label || t('title')}</h2>
        </div>

        {page === 'appointments' && <section style={{ ...s.card, marginTop: 0 }}>
          <h2 style={s.h2}>{t('appts')} · {r.patient.facility}</h2>
          {r.appointments.length === 0 && <div style={s.sub}>{t('noAppts')}</div>}
          {r.appointments.map((a) => <div key={a.id} style={s.row}><div><div style={{ fontWeight: 700 }}>{fmtDate(a.date)}{a.time ? ` · ${String(a.time).slice(0, 5)}` : ''}</div><div style={s.sub}>{[a.department, a.clinician, a.type].filter(Boolean).join(' · ') || a.status}</div>{a.video_link && /^https:\/\//.test(a.video_link) && <a href={a.video_link} target="_blank" rel="noreferrer" style={{ color: C.brand, fontSize: 14, fontWeight: 600 }}>{t('joinVideo')}</a>}</div>{a.can_cancel && <button type="button" style={{ ...s.link, color: C.danger }} onClick={() => cancel(a)}>{t('cancel')}</button>}</div>)}
          {r.patient.can_request && (showRequest ? <RequestForm record={r} token={token} onDone={(m) => { setMsg(m); setShowRequest(false) }} /> : <button type="button" style={{ ...s.btnL, marginTop: 12 }} onClick={() => setShowRequest(true)}>{t('requestAppt')}</button>)}
        </section>}

        {page === 'results' && <section style={{ ...s.card, marginTop: 0 }}><h2 style={s.h2}>{t('results')}</h2>{r.results.length === 0 && <div style={s.sub}>{t('noResults')}</div>}{r.results.map((x, i) => <div key={i} style={s.row}><div><div style={{ fontWeight: 600 }}>{x.test}</div><div style={s.sub}>{fmtDate(x.date)}</div></div><div style={{ textAlign: 'right', maxWidth: '55%' }}>{x.released ? <><div>{x.result || t('readyAsk')}</div>{x.interpretation && <div style={s.sub}>{x.interpretation}</div>}</> : <span style={s.sub}>{x.note}</span>}</div></div>)}</section>}

        {page === 'medicines' && <section style={{ ...s.card, marginTop: 0 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>{[['long', t('longTerm')], ['recent', t('lastSixMonths')]].map(([id, label]) => <button key={id} type="button" aria-pressed={medicineTab === id} onClick={() => setMedicineTab(id)} style={{ padding: '9px 6px', borderRadius: 9, border: `1px solid ${medicineTab === id ? C.brand : C.border}`, background: medicineTab === id ? C.brand : '#fff', color: medicineTab === id ? '#fff' : C.text, fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>{label}</button>)}</div>
          {medicineTab === 'long' ? chronic.length ? chronic.map((c) => <ConditionBlock key={c.id} condition={c} record={r} token={token} onDone={done} />) : <div style={s.sub}>{t('none')}</div> : r.medicines.length ? r.medicines.map((m, i) => <div key={i} style={{ ...s.card, margin: '8px 0', padding: 12 }}><div style={{ fontWeight: 750 }}>{m.name}</div><div style={s.sub}>{m.how}</div><div style={{ ...s.sub, marginTop: 6 }}>{t('lastVisit')}: {fmtDate(m.date)}</div></div>) : <div style={s.sub}>{t('none')}</div>}
        </section>}

        {page === 'pregnancy' && <PregnancyCard maternal={r.maternal} />}
        {page === 'chronic' && <section style={{ ...s.card, marginTop: 0 }} aria-label={t('chronic')}><h2 style={{ ...s.h2, marginBottom: 0 }}>{t('chronic')}</h2>{chronic.map((c) => <ConditionBlock key={c.id} condition={c} record={r} token={token} onDone={done} />)}</section>}
        {page === 'vaccines' && <><VaccineCard schedule={schedule} />{r.immunisations.length > 0 && <section style={{ ...s.card, marginTop: 8 }}><h2 style={s.h2}>{t('immunisations')}</h2>{r.immunisations.map((m, i) => <div key={i} style={s.row}><span>{m.vaccine}</span><span style={s.sub}>{fmtDate(m.date)}</span></div>)}</section>}</>}
        {page === 'bills' && <section style={{ ...s.card, marginTop: 0 }}><h2 style={s.h2}>{t('bills')}</h2>{r.bills.length === 0 && <div style={s.sub}>{t('nothing')}</div>}{r.bills.map((b, i) => <div key={i} style={s.row}><div><div style={{ fontWeight: 600 }}>{b.number || t('bill')}</div><div style={s.sub}>{fmtDate(b.date)} · {t('total')} {kes(b.total)}</div></div><div style={{ fontWeight: 700, color: C.warn }}>{kes(b.balance)}</div></div>)}{r.bills.length > 0 && <div style={{ ...s.sub, marginTop: 8 }}>{t('payAt', { f: r.patient.facility })}</div>}</section>}
      </>}
    </>
  )
}

/* ───────────────────────── profile tab ───────────────────────── */
function PhotoBlock({ record, token, reload, setMsg, setErr }) {
  const t = useT()
  const p = record.profile || {}
  const [busy, setBusy] = useState(false)
  const gallery = useRef(null)
  const camera = useRef(null)
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setErr(''); setMsg(''); setBusy(true)
    try {
      if (!/^image\//.test(file.type)) throw new Error('Please choose a picture.')
      const image = await compressPhoto(file)
      await portalCall('upload_photo', { patient_id: record.patient.id, image }, token)
      setMsg(t('photoSent')); reload()
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  async function remove() {
    setErr(''); setMsg('')
    try { await portalCall('remove_photo', { patient_id: record.patient.id }, token); setMsg(t('photoRemoved')); reload() } catch (x) { setErr(x.message) }
  }
  const state = p.photo_status === 'pending' ? ['blue', t('photoPending')] : p.photo_status === 'rejected' ? ['amber', t('photoRejected')] : p.photo_url ? ['green', t('photoOk')] : null
  return (
    <section style={s.card}>
      <h2 style={s.h2}>{t('photo')}</h2>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <Avatar url={p.photo_url} name={record.patient.name} size={96} />
        <div style={{ flex: 1, minWidth: 180 }}>
          {state && <div style={{ marginBottom: 8 }}><Pill tone={state[0]}>{state[1]}</Pill></div>}
          {record.patient.can_photo ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" style={{ ...s.btnL, width: 'auto', padding: '10px 14px' }} disabled={busy} onClick={() => camera.current?.click()}>{busy ? t('sending') : t('takeSelfie')}</button>
              <button type="button" style={{ ...s.btnL, width: 'auto', padding: '10px 14px' }} disabled={busy} onClick={() => gallery.current?.click()}>{t('choosePhoto')}</button>
              {(p.photo_url || p.photo_status === 'pending') && <button type="button" style={{ ...s.link, color: C.danger }} onClick={remove}>{t('removePhoto')}</button>}
              <input ref={camera} type="file" accept="image/*" capture="user" hidden onChange={pick} aria-label={t('takeSelfie')} />
              <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} aria-label={t('choosePhoto')} />
            </div>
          ) : null}
        </div>
      </div>
      <p style={{ ...s.sub, marginBottom: 0 }}>{t('photoConsent')}</p>
    </section>
  )
}

function Field({ label, value }) {
  const t = useT()
  return <div style={s.row}><span style={s.sub}>{label}</span><span style={{ textAlign: 'right', maxWidth: '65%' }}>{value || <span style={s.sub}>{t('notRecorded')}</span>}</span></div>
}

function ProfileView({ record, token, reload, lang, setLang, onBack }) {
  const t = useT()
  const p = record.profile
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const initial = { phone2: p?.phone2 || '', address: p?.address || '', next_of_kin_name: p?.next_of_kin_name || '', next_of_kin_phone: p?.next_of_kin_phone || '', next_of_kin_relationship: p?.next_of_kin_relationship || '' }
  const [f, setF] = useState(initial)
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  if (!p) return <><div style={{ ...s.card, background: C.brand, border: 0, padding: 10, marginBottom: 8 }}><button type="button" onClick={onBack} style={{ ...s.link, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><span aria-hidden="true" style={{ fontSize: 22 }}>‹</span>{t('backHome')}</button></div><section style={s.card}><h2 style={s.h2}>{t('profileUnavailable')}</h2><p style={{ ...s.sub, marginBottom: 0 }}>{t('profileUnavailableHelp')}</p></section></>

  async function saveChanges(e) {
    e.preventDefault(); setErr(''); setMsg('')
    const changes = Object.fromEntries(Object.entries(f).filter(([k, v]) => String(v).trim() !== String(initial[k]).trim()))
    if (!Object.keys(changes).length) { setErr(t('noChange')); return }
    setBusy(true)
    try { await portalCall('update_profile', { patient_id: record.patient.id, changes }, token); setMsg(t('changeSent')); reload() } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  async function savePrefs(next) {
    setErr(''); setMsg('')
    try { await portalCall('set_prefs', { patient_id: record.patient.id, ...next }, token); if (next.portal_language) setLang(next.portal_language); setMsg(t('saved')); reload() } catch (x) { setErr(x.message) }
  }
  async function sendIssue(e) {
    e.preventDefault(); setErr(''); setMsg('')
    if (!issue.trim()) return
    try { await portalCall('report_issue', { patient_id: record.patient.id, message: issue }, token); setIssue(''); setMsg(t('issueSent')) } catch (x) { setErr(x.message) }
  }
  const canEdit = record.patient.can_edit_profile
  return (
    <>
      <div style={{ ...s.card, background: C.brand, border: 0, padding: 10, marginBottom: 8 }}>
        <button type="button" onClick={onBack} style={{ ...s.link, color: '#fff', display: 'flex', alignItems: 'center', gap: 8 }}><span aria-hidden="true" style={{ fontSize: 22 }}>‹</span>{t('backHome')}</button>
      </div>
      {msg && <div role="status" style={s.ok}>{msg}</div>}
      {err && <div role="alert" style={s.err}>{err}</div>}
      <PhotoBlock record={record} token={token} reload={reload} setMsg={setMsg} setErr={setErr} />

      <section style={s.card}>
        <h2 style={s.h2}>{t('details')}</h2>
        <Field label={t('name')} value={p.name || record.patient.name} />
        <Field label={t('patientNo')} value={p.patient_number} />
        <Field label={t('dob')} value={p.dob ? fmtDate(p.dob) : ''} />
        <Field label={t('sex')} value={p.gender} />
        <Field label={t('phone')} value={p.phone} />
        <div style={{ ...s.sub, marginTop: 6 }}>{t('phoneChange')}</div>
        <Field label={t('bloodGroup')} value={p.blood_group && p.blood_group !== 'Unknown' ? p.blood_group : ''} />
        <Field label={t('allergies')} value={p.allergies} />
      </section>

      <section style={s.card}>
        <h2 style={s.h2}>{t('contact')}</h2>
        {p.pending_changes?.length > 0 && <div role="status" style={{ ...s.ok, background: C.blueL, color: C.blue }}>{t('changePending')}</div>}
        {canEdit ? (
          <form onSubmit={saveChanges}>
            {[['phone2', 'altPhone', 'tel'], ['address', 'address', 'text'], ['next_of_kin_name', 'nokName', 'text'], ['next_of_kin_phone', 'nokPhone', 'tel'], ['next_of_kin_relationship', 'nokRel', 'text']].map(([k, label, type]) => (
              <div key={k}>
                <label style={s.label} htmlFor={`pf-${k}`}>{t(label)}</label>
                <input id={`pf-${k}`} style={s.input} type={type} maxLength={120} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
              </div>
            ))}
            <button type="submit" style={{ ...s.btn, marginTop: 14 }} disabled={busy}>{busy ? t('sending') : t('reqChange')}</button>
          </form>
        ) : (<>
          <Field label={t('altPhone')} value={p.phone2} /><Field label={t('address')} value={p.address} />
          <Field label={t('nokName')} value={p.next_of_kin_name} /><Field label={t('nokPhone')} value={p.next_of_kin_phone} /><Field label={t('nokRel')} value={p.next_of_kin_relationship} />
        </>)}
      </section>

      <section style={s.card}>
        <h2 style={s.h2}>{t('prefs')}</h2>
        <label style={s.label} htmlFor="pf-lang">{t('language')}</label>
        <select id="pf-lang" style={s.input} value={lang} onChange={(e) => savePrefs({ portal_language: e.target.value })}>
          <option value="en">English</option><option value="sw">Kiswahili</option>
        </select>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 14, fontSize: 14 }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={p.sms_reminders !== false} onChange={(e) => savePrefs({ portal_reminders: e.target.checked })} />
          <span>{t('smsRem')}</span>
        </label>
      </section>

      <section style={s.card}>
        <h2 style={s.h2}>{t('issue')}</h2>
        <form onSubmit={sendIssue}>
          <label style={{ ...s.label, marginTop: 0 }} htmlFor="pf-issue">{t('issuePh')}</label>
          <textarea id="pf-issue" style={{ ...s.input, minHeight: 80 }} maxLength={500} value={issue} onChange={(e) => setIssue(e.target.value)} />
          <button type="submit" style={{ ...s.btnL, marginTop: 10 }} disabled={!issue.trim()}>{t('sendIssue')}</button>
        </form>
      </section>
    </>
  )
}

/* ───────────────────────── page ───────────────────────── */
export default function PatientPortal() {
  const [token, setToken] = useState(store.get)
  const [data, setData] = useState(null)
  const [active, setActive] = useState(0)
  const [view, setView] = useState('record')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [lang, setLang] = useState(() => (typeof navigator !== 'undefined' && /^sw/i.test(navigator.language || '') ? 'sw' : 'en'))
  const langSet = useRef(false)
  const t = useCallback((k, v) => fill(T[lang]?.[k] ?? T.en[k] ?? k, v), [lang])

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true); setErr('')
    try { setData(await portalCall('summary', {}, token)) } catch (e) {
      if (e.status === 401) { store.set(''); setToken('') }
      setErr(e.message)
    }
    setLoading(false)
  }, [token])
  useEffect(() => { void load() }, [load])

  const records = data?.records || []
  const record = records[Math.min(active, records.length - 1)]

  // The language the patient saved at the hospital wins the first time a record loads.
  useEffect(() => {
    const saved = record?.profile?.language
    if (saved && !langSet.current && T[saved]) { langSet.current = true; setLang(saved) }
  }, [record])

  async function signOut() {
    try { await portalCall('logout', {}, token) } catch { /* ignore */ }
    store.set(''); setToken(''); setData(null); setView('record'); langSet.current = false
  }
  const pickLang = (l) => { langSet.current = true; setLang(l) }

  return (
    <LangCtx.Provider value={t}>
      <main style={s.page} lang={lang}>
        <div style={s.wrap}>
          <LangSwitch lang={lang} setLang={pickLang} />
          <Header onSignOut={token ? signOut : null} record={token ? record : null} />
          {err && <div role="alert" style={s.err}>{err}</div>}
          {!token && <SignIn onSignedIn={setToken} />}
          {token && loading && !data && <div style={s.card} role="status">{t('loading')}</div>}
          {token && data && records.length === 0 && <div style={s.card}>{t('noRecords')}</div>}
          {token && data?.welcome && <div style={{ ...s.card, background: C.warnL }}>{data.welcome}</div>}
          {records.length > 1 && (
            <div role="tablist" aria-label="Family members and facilities" style={{ display: 'flex', gap: 8, overflowX: 'auto', marginBottom: 12 }}>
              {records.map((r, i) => (
                <button key={r.patient.id} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)}
                  style={{ padding: '8px 12px', borderRadius: 999, border: `1px solid ${i === active ? C.brand : C.border}`, background: i === active ? C.brandL : '#fff', color: i === active ? C.brand : C.text, fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                  {r.patient.name} · {r.patient.facility}
                </button>
              ))}
            </div>
          )}
          {record && (view === 'profile'
            ? <ProfileView key={`p-${record.patient.id}`} record={record} token={token} reload={load} lang={lang} setLang={pickLang} onBack={() => setView('record')} />
            : <Record key={record.patient.id} record={record} token={token} reload={load} onProfile={() => setView('profile')} />)}
          <p style={{ ...s.sub, textAlign: 'center' }}>{t('emergency')}</p>
        </div>
      </main>
    </LangCtx.Provider>
  )
}
