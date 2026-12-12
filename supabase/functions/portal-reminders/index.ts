// supabase/functions/portal-reminders/index.ts — sends the daily SMS reminders. Run once a day (see section 6 of the SQL file).
//
// Secrets needed:  CRON_SECRET (you choose it), AT_USERNAME and AT_API_KEY (Africa's Talking — you already use these for codes)
//                  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
//
// Privacy rules built in:
//   • messages never name a condition, a drug, a clinic type or a pregnancy — only "a visit", "your medicine" and the facility name
//   • patients who switched reminders off (patients.portal_reminders = false) are skipped
//   • conditions in portal_settings.sensitive_conditions (default hiv / tb / mental) are never reminded about
//   • each reminder is sent once (portal_reminder_log)
//
// Table / column names below follow your appointments, ncd_enrolments and anc_pregnancies tables. If your
// appointments table uses different names, change the one marked  ← CHECK.

// deno-lint-ignore-file no-explicit-any
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const nairobi = (offsetDays = 0) => new Date(Date.now() + 3 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10)

const WORDS: Record<string, Record<string, string>> = {
  en: {
    visit: 'RemedacareHMS: You have a visit at {f} on {d}. Please come on time. Reply STOP in the portal settings to turn off reminders.',
    refill: 'RemedacareHMS: Your medicine refill at {f} is due soon. Please visit or request it in the portal.',
    missed: 'RemedacareHMS: We missed you at {f}. Please come in soon or call the clinic to choose a new day.',
    anc: 'RemedacareHMS: Your clinic visit at {f} is due on {d}. Please come in.',
  },
  sw: {
    visit: 'RemedacareHMS: Una miadi {f} tarehe {d}. Tafadhali fika kwa wakati. Zima vikumbusho kwenye mipangilio ya portal.',
    refill: 'RemedacareHMS: Muda wa kuongezewa dawa {f} unakaribia. Tafadhali tembelea au omba kwenye portal.',
    missed: 'RemedacareHMS: Hatukukuona {f}. Tafadhali njoo hivi karibuni au piga simu kuchagua siku mpya.',
    anc: 'RemedacareHMS: Una ziara ya kliniki {f} tarehe {d}. Tafadhali njoo.',
  },
}

const toE164 = (p: string) => {
  const d = String(p || '').replace(/[^\d+]/g, '')
  if (/^\+254\d{9}$/.test(d)) return d
  if (/^254\d{9}$/.test(d)) return `+${d}`
  if (/^0\d{9}$/.test(d)) return `+254${d.slice(1)}`
  return ''
}

async function sendSms(to: string, message: string) {
  const apiKey = Deno.env.get('AT_API_KEY') || ''
  const username = Deno.env.get('AT_USERNAME') || ''
  if (!apiKey || !username) return false
  try {
    const res = await fetch('https://api.africastalking.com/version1/messaging', {
      method: 'POST',
      headers: { apiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username, to, message }),
      signal: AbortSignal.timeout(15_000),
    })
    return res.ok
  } catch { return false }
}

const patientsCache = new Map<string, any>()
async function loadPatients(ids: any[]) {
  const need = [...new Set(ids.map(String))].filter((i) => !patientsCache.has(i))
  if (need.length) {
    const { data } = await sb.from('patients').select('id, hospital_id, phone, portal_language, portal_reminders').in('id', need)
    for (const p of data || []) patientsCache.set(String(p.id), p)
  }
  return (id: any) => patientsCache.get(String(id))
}

const hospitalCache = new Map<string, { name: string; sensitive: string[]; on: boolean }>()
async function hospital(id: any) {
  const key = String(id)
  if (!hospitalCache.has(key)) {
    const [{ data: h }, { data: s }] = await Promise.all([
      sb.from('hospitals').select('name').eq('id', id).maybeSingle(), // ← CHECK: your hospitals table / name column
      sb.from('portal_settings').select('enabled, sensitive_conditions').eq('hospital_id', id).maybeSingle(),
    ])
    hospitalCache.set(key, { name: h?.name || 'your hospital', sensitive: (s?.sensitive_conditions || ['hiv', 'tb', 'mental']).map((x: string) => x.toLowerCase()), on: !!s?.enabled })
  }
  return hospitalCache.get(key)!
}

async function remind(patient: any, kind: string, refDate: string, key: 'visit' | 'refill' | 'missed' | 'anc', date?: string) {
  if (!patient || patient.portal_reminders === false) return 0
  const h = await hospital(patient.hospital_id)
  if (!h.on) return 0
  const to = toE164(patient.phone)
  if (!to) return 0
  const { error } = await sb.from('portal_reminder_log').insert({ patient_id: patient.id, kind, ref_date: refDate }) // unique → fails if already sent
  if (error) return 0
  const lang = patient.portal_language === 'sw' ? 'sw' : 'en'
  const text = WORDS[lang][key].replace('{f}', h.name).replace('{d}', date ? new Date(date).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' }) : '')
  return (await sendSms(to, text)) ? 1 : 0
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get('CRON_SECRET') || ''
  if (!cronSecret || req.headers.get('x-cron-secret') !== cronSecret) return new Response('Forbidden', { status: 403 })
  const tomorrow = nairobi(1), today = nairobi(0), yesterday = nairobi(-1), in3 = nairobi(3)
  const sent = { visit: 0, refill: 0, missed: 0, anc: 0 }

  // 1. Appointments tomorrow
  const { data: appts } = await sb.from('appointments').select('id, patient_id, appointment_date, status').eq('appointment_date', tomorrow).in('status', ['Scheduled', 'Confirmed'])
  const pOf = await loadPatients((appts || []).map((a: any) => a.patient_id))
  for (const a of appts || []) sent.visit += await remind(pOf(a.patient_id), `appt:${a.id}`, tomorrow, 'visit', a.appointment_date)

  // 2. Long-term care: refill due in 3 days, review visit tomorrow, review missed yesterday (sensitive conditions skipped)
  const { data: enrols } = await sb.from('ncd_enrolments').select('id, patient_id, hospital_id, condition_code, condition_label, next_visit_due, refill_due, status').eq('status', 'active')
    .or(`refill_due.eq.${in3},next_visit_due.eq.${tomorrow},next_visit_due.eq.${yesterday}`)
  const pOf2 = await loadPatients((enrols || []).map((e: any) => e.patient_id))
  for (const e of enrols || []) {
    const h = await hospital(e.hospital_id)
    const code = String(e.condition_code || '').toLowerCase(), label = String(e.condition_label || '').toLowerCase()
    if (h.sensitive.some((w) => code === w || label.includes(w))) continue
    const p = pOf2(e.patient_id)
    if (e.refill_due === in3) sent.refill += await remind(p, `refill:${e.id}`, in3, 'refill')
    if (e.next_visit_due === tomorrow) sent.visit += await remind(p, `review:${e.id}`, tomorrow, 'visit', tomorrow)
    if (e.next_visit_due === yesterday) sent.missed += await remind(p, `missed:${e.id}`, yesterday, 'missed')
  }

  // 3. Antenatal visit due tomorrow or the day after (message does not mention pregnancy)
  const { data: preg } = await sb.from('anc_pregnancies').select('id, patient_id, next_contact_due').eq('status', 'active').in('next_contact_due', [tomorrow, nairobi(2)])
  const pOf3 = await loadPatients((preg || []).map((x: any) => x.patient_id))
  for (const x of preg || []) sent.anc += await remind(pOf3(x.patient_id), `anc:${x.id}`, x.next_contact_due, 'anc', x.next_contact_due)

  return new Response(JSON.stringify({ ok: true, date: today, sent }), { headers: { 'Content-Type': 'application/json' } })
})
