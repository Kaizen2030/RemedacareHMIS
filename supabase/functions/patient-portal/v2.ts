// supabase/functions/patient-portal/v2.ts — new in portal v2. Put this file next to your existing index.ts.
//
//   enrichRecord(ctx)  → extra fields for each record in the "summary" reply (profile, maternal, chronic, flags)
//   v2Actions[action]  → handlers for: update_profile, set_prefs, upload_photo, remove_photo, request_refill,
//                        log_reading, report_issue
//
// ctx = { sb, patient, settings, phone }
//   sb       the service-role Supabase client your function already creates
//   patient  the full `patients` row, ALREADY CHECKED to belong to the signed-in phone/session
//   settings the facility's `portal_settings` row (may be null → defaults)
//   phone    the signed-in phone number (only used for the activity log)
// See INTEGRATION.md for the 3 places to wire this into index.ts.

// deno-lint-ignore-file no-explicit-any
export type Ctx = { sb: any; patient: any; settings: any; phone: string }

export class PortalError extends Error {
  status: number
  constructor(message: string, status = 400) { super(message); this.status = status }
}

const BUCKET = 'portal-photos'
const MAX_PHOTO_BYTES = 250_000
const on = (v: any, dflt = true) => (v === undefined || v === null ? dflt : !!v)
const clean = (v: any, max = 200) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max)
const day = (d: Date) => d.toISOString().slice(0, 10)

async function logEvent(ctx: Ctx, event: string) {
  try { await ctx.sb.from('portal_events').insert({ hospital_id: ctx.patient.hospital_id, phone: ctx.phone, event }) } catch { /* the log must never break the request */ }
}

export const sensitiveCodes = (settings: any): string[] =>
  (settings?.sensitive_conditions ?? ['hiv', 'tb', 'mental']).map((x: string) => String(x).trim().toLowerCase()).filter(Boolean)

const isSensitive = (e: any, list: string[]) => {
  const code = String(e.condition_code || '').toLowerCase()
  const label = String(e.condition_label || '').toLowerCase()
  return list.some((w) => code === w || label.includes(w))
}

/* ───────────────────────── extra fields for the summary reply ───────────────────────── */
export async function enrichRecord(ctx: Ctx) {
  const { sb, patient: p, settings } = ctx
  const flags = {
    can_photo: on(settings?.allow_photos),
    can_edit_profile: on(settings?.allow_profile_edits),
    can_log_readings: on(settings?.allow_readings),
  }

  // ── profile (+ photo)
  let photo_url: string | null = null
  if (p.photo_path) {
    const { data } = await sb.storage.from(BUCKET).createSignedUrl(p.photo_path, 3600)
    photo_url = data?.signedUrl || null
  }
  const { data: reqs } = await sb.from('portal_requests').select('kind, status, payload, created_at')
    .eq('patient_id', p.id).in('kind', ['photo', 'profile_change']).order('created_at', { ascending: false }).limit(10)
  const lastPhoto = (reqs || []).find((r: any) => r.kind === 'photo')
  const profile = {
    name: p.full_name, patient_number: p.patient_number, dob: p.dob, age: p.age, gender: p.gender,
    phone: p.phone, phone2: p.phone2, address: p.address, blood_group: p.blood_group, allergies: p.allergies,
    next_of_kin_name: p.next_of_kin_name || p.next_of_kin, next_of_kin_phone: p.next_of_kin_phone, next_of_kin_relationship: p.next_of_kin_relationship,
    language: p.portal_language || 'en', sms_reminders: p.portal_reminders !== false,
    photo_url, photo_status: lastPhoto?.status === 'pending' ? 'pending' : lastPhoto?.status === 'rejected' && !photo_url ? 'rejected' : photo_url ? 'approved' : 'none',
    pending_changes: (reqs || []).filter((r: any) => r.kind === 'profile_change' && r.status === 'pending').map((r: any) => Object.keys(r.payload?.changes || {})).flat(),
  }

  // ── pregnancy (never sends risk flags — those can reveal HIV / syphilis status)
  let maternal: any = null
  if (on(settings?.show_maternal) && String(p.gender || '').toLowerCase().startsWith('f')) {
    const { data: preg } = await sb.from('anc_pregnancies').select('*').eq('patient_id', p.id).eq('status', 'active').order('created_at', { ascending: false }).limit(1)
    const cur = preg?.[0]
    let contacts: any[] = []
    if (cur) {
      const { data } = await sb.from('anc_contacts').select('visit_date, ga_weeks').eq('pregnancy_id', cur.id).order('visit_date')
      contacts = data || []
    }
    const { data: del } = await sb.from('anc_pregnancies').select('*').eq('patient_id', p.id).eq('status', 'delivered').order('created_at', { ascending: false }).limit(1)
    const d = del?.[0]
    const deliveredOn = d ? String(d.delivered_on || d.delivery_date || d.updated_at || '').slice(0, 10) : ''
    const recent = deliveredOn && (Date.now() - new Date(deliveredOn).getTime()) / 86400000 <= 56
    if (cur || recent) {
      maternal = {
        pregnancy: cur ? { lmp: cur.lmp, edd: cur.edd, anc_number: cur.anc_number, contacts } : null,
        postnatal: recent ? { delivered_on: deliveredOn } : null,
      }
    }
  }

  // ── long-term care (hides sensitive conditions entirely)
  let chronic: any = null
  if (on(settings?.show_chronic)) {
    const hide = sensitiveCodes(settings)
    const { data: all } = await sb.from('ncd_enrolments').select('*').eq('patient_id', p.id).eq('status', 'active')
    const enrols = (all || []).filter((e: any) => !isSensitive(e, hide))
    if (enrols.length) {
      const ids = enrols.map((e: any) => e.id)
      const [{ data: visits }, { data: cfg }, { data: pend }] = await Promise.all([
        sb.from('ncd_visits').select('*').in('enrolment_id', ids).order('visit_date', { ascending: false }).limit(60),
        sb.from('ncd_condition_config').select('*'),
        sb.from('portal_requests').select('payload').eq('patient_id', p.id).eq('kind', 'refill').eq('status', 'pending'),
      ])
      const pendingFor = new Set((pend || []).map((r: any) => String(r.payload?.enrolment_id)))
      const cfgByCode: Record<string, any> = Object.fromEntries((cfg || []).map((c: any) => [c.code, c]))
      chronic = {
        conditions: enrols.map((e: any) => {
          const mine = (visits || []).filter((v: any) => String(v.enrolment_id) === String(e.id)).slice(0, 8).reverse() // oldest → newest
          const defaults = cfgByCode[e.condition_code]
          const baseTargets = defaults?.targets || defaults?.default_targets || {}
          const meds = [...mine].reverse().find((v: any) => v.medications)?.medications || null
          return {
            id: e.id, code: e.condition_code, label: e.condition_label || e.condition_code,
            control_status: e.control_status || 'unknown', next_visit_due: e.next_visit_due, refill_due: e.refill_due,
            targets: { ...baseTargets, ...(e.targets || {}) }, medications: meds,
            visits: mine.map((v: any) => ({ visit_date: v.visit_date, bp_sys: v.bp_sys, bp_dia: v.bp_dia, fbs: v.fbs, rbs: v.rbs, hba1c: v.hba1c, weight_kg: v.weight_kg, peak_flow: v.peak_flow, act_score: v.act_score })),
            pending_refill: pendingFor.has(String(e.id)), can_request_refill: true,
          }
        }),
      }
    }
  }
  return { flags, profile, maternal, chronic }
}

/* ───────────────────────── write actions ───────────────────────── */
async function update_profile(ctx: Ctx, body: any) {
  if (!on(ctx.settings?.allow_profile_edits)) throw new PortalError('Profile changes are not switched on at this facility.', 403)
  const allowed = ['phone2', 'address', 'next_of_kin_name', 'next_of_kin_phone', 'next_of_kin_relationship']
  const changes: Record<string, string> = {}
  for (const k of allowed) if (body.changes && k in body.changes) changes[k] = clean(body.changes[k], 120)
  for (const k of ['phone2', 'next_of_kin_phone']) if (changes[k] && !/^[+0-9 ()-]{7,20}$/.test(changes[k])) throw new PortalError('That phone number does not look right.')
  if (!Object.keys(changes).length) throw new PortalError('Nothing to change.')
  const { data: open } = await ctx.sb.from('portal_requests').select('id').eq('patient_id', ctx.patient.id).eq('kind', 'profile_change').eq('status', 'pending')
  for (const o of open || []) await ctx.sb.from('portal_requests').update({ status: 'superseded' }).eq('id', o.id)
  const { error } = await ctx.sb.from('portal_requests').insert({ hospital_id: ctx.patient.hospital_id, patient_id: ctx.patient.id, kind: 'profile_change', payload: { changes, current: Object.fromEntries(allowed.map((k) => [k, ctx.patient[k] ?? null])) } })
  if (error) throw new PortalError('Could not send your request. Please try again.', 500)
  await logEvent(ctx, 'profile_change_requested')
  return { ok: true, message: 'Request sent. Reception will confirm the change.' }
}

async function set_prefs(ctx: Ctx, body: any) {
  const patch: Record<string, any> = {}
  if (body.portal_language !== undefined) {
    if (!['en', 'sw'].includes(body.portal_language)) throw new PortalError('Unknown language.')
    patch.portal_language = body.portal_language
  }
  if (body.portal_reminders !== undefined) patch.portal_reminders = !!body.portal_reminders
  if (!Object.keys(patch).length) throw new PortalError('Nothing to save.')
  const { error } = await ctx.sb.from('patients').update(patch).eq('id', ctx.patient.id)
  if (error) throw new PortalError('Could not save. Please try again.', 500)
  await logEvent(ctx, 'prefs_changed')
  return { ok: true, message: 'Saved.' }
}

async function upload_photo(ctx: Ctx, body: any) {
  if (!on(ctx.settings?.allow_photos)) throw new PortalError('Photos are not switched on at this facility.', 403)
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image || ''))
  if (!m) throw new PortalError('Please send a JPEG photo.')
  const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))
  if (bytes.length > MAX_PHOTO_BYTES) throw new PortalError('That photo is too large.')
  if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) throw new PortalError('That file is not a photo.')
  const since = new Date(Date.now() - 86400000).toISOString()
  const { count } = await ctx.sb.from('portal_requests').select('id', { count: 'exact', head: true }).eq('patient_id', ctx.patient.id).eq('kind', 'photo').gte('created_at', since)
  if ((count || 0) >= 5) throw new PortalError('You have sent several photos today. Please try again tomorrow.', 429)

  const path = `${ctx.patient.hospital_id}/${ctx.patient.id}/${crypto.randomUUID()}.jpg`
  const up = await ctx.sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
  if (up.error) throw new PortalError('Could not save the photo. Please try again.', 500)
  const { data: open } = await ctx.sb.from('portal_requests').select('id, payload').eq('patient_id', ctx.patient.id).eq('kind', 'photo').eq('status', 'pending')
  for (const o of open || []) { await ctx.sb.from('portal_requests').update({ status: 'superseded' }).eq('id', o.id); if (o.payload?.path) await ctx.sb.storage.from(BUCKET).remove([o.payload.path]) }
  const { error } = await ctx.sb.from('portal_requests').insert({ hospital_id: ctx.patient.hospital_id, patient_id: ctx.patient.id, kind: 'photo', payload: { path } })
  if (error) throw new PortalError('Could not send your photo. Please try again.', 500)
  await logEvent(ctx, 'photo_uploaded')
  return { ok: true, message: 'Photo sent. Reception will check it.' }
}

async function remove_photo(ctx: Ctx, _body: any) {
  const paths: string[] = []
  if (ctx.patient.photo_path) paths.push(ctx.patient.photo_path)
  const { data: open } = await ctx.sb.from('portal_requests').select('id, payload').eq('patient_id', ctx.patient.id).eq('kind', 'photo').eq('status', 'pending')
  for (const o of open || []) { await ctx.sb.from('portal_requests').update({ status: 'superseded' }).eq('id', o.id); if (o.payload?.path) paths.push(o.payload.path) }
  await ctx.sb.from('patients').update({ photo_path: null }).eq('id', ctx.patient.id)
  if (paths.length) await ctx.sb.storage.from(BUCKET).remove(paths)
  await logEvent(ctx, 'photo_removed')
  return { ok: true, message: 'Photo removed.' }
}

async function ownedEnrolment(ctx: Ctx, id: any) {
  const { data } = await ctx.sb.from('ncd_enrolments').select('*').eq('id', id).eq('patient_id', ctx.patient.id).eq('status', 'active').maybeSingle()
  if (!data || isSensitive(data, sensitiveCodes(ctx.settings))) throw new PortalError('We could not find that clinic record.', 404)
  return data
}

async function request_refill(ctx: Ctx, body: any) {
  if (!on(ctx.settings?.show_chronic)) throw new PortalError('Refill requests are not switched on at this facility.', 403)
  const e = await ownedEnrolment(ctx, body.enrolment_id)
  const { data: open } = await ctx.sb.from('portal_requests').select('id, payload').eq('patient_id', ctx.patient.id).eq('kind', 'refill').eq('status', 'pending')
  if ((open || []).some((o: any) => String(o.payload?.enrolment_id) === String(e.id))) return { ok: true, message: 'Your refill request is already with the pharmacy.' }
  const { error } = await ctx.sb.from('portal_requests').insert({ hospital_id: ctx.patient.hospital_id, patient_id: ctx.patient.id, kind: 'refill', payload: { enrolment_id: e.id, condition: e.condition_label || e.condition_code, refill_due: e.refill_due, note: clean(body.note) } })
  if (error) throw new PortalError('Could not send your request. Please try again.', 500)
  await logEvent(ctx, 'refill_requested')
  return { ok: true, message: 'Refill requested. The pharmacy will contact you when it is ready.' }
}

const RANGES: Record<string, [number, number]> = { bp_sys: [50, 300], bp_dia: [30, 200], fbs: [1, 50], rbs: [1, 50], weight_kg: [1, 400], peak_flow: [30, 900] }
async function log_reading(ctx: Ctx, body: any) {
  if (!on(ctx.settings?.allow_readings)) throw new PortalError('Home readings are not switched on at this facility.', 403)
  const e = await ownedEnrolment(ctx, body.enrolment_id)
  const readings: Record<string, number> = {}
  for (const [k, [lo, hi]] of Object.entries(RANGES)) {
    if (body.values?.[k] === undefined || body.values[k] === '') continue
    const n = Number(body.values[k])
    if (!Number.isFinite(n) || n < lo || n > hi) throw new PortalError('One of the numbers does not look right. Please check and try again.')
    readings[k] = n
  }
  if (!Object.keys(readings).length) throw new PortalError('Enter at least one reading.')
  const since = new Date(Date.now() - 86400000).toISOString()
  const { count } = await ctx.sb.from('portal_readings').select('id', { count: 'exact', head: true }).eq('patient_id', ctx.patient.id).gte('taken_at', since)
  if ((count || 0) >= 20) throw new PortalError('That is plenty for today. Please try again tomorrow.', 429)
  const { error } = await ctx.sb.from('portal_readings').insert({ hospital_id: ctx.patient.hospital_id, patient_id: ctx.patient.id, enrolment_id: String(e.id), readings })
  if (error) throw new PortalError('Could not save your reading. Please try again.', 500)
  await logEvent(ctx, 'reading_logged')
  return { ok: true, message: 'Reading saved.' }
}

async function report_issue(ctx: Ctx, body: any) {
  const text = clean(body.message, 500)
  if (!text) throw new PortalError('Please write a short message.')
  const since = new Date(Date.now() - 86400000).toISOString()
  const { count } = await ctx.sb.from('portal_requests').select('id', { count: 'exact', head: true }).eq('patient_id', ctx.patient.id).eq('kind', 'message').gte('created_at', since)
  if ((count || 0) >= 5) throw new PortalError('You have sent several messages today. Please try again tomorrow.', 429)
  const { error } = await ctx.sb.from('portal_requests').insert({ hospital_id: ctx.patient.hospital_id, patient_id: ctx.patient.id, kind: 'message', payload: { text } })
  if (error) throw new PortalError('Could not send your message. Please try again.', 500)
  await logEvent(ctx, 'message_sent')
  return { ok: true, message: 'Thank you. The clinic will review this.' }
}

export const v2Actions: Record<string, (ctx: Ctx, body: any) => Promise<any>> = {
  update_profile, set_prefs, upload_photo, remove_photo, request_refill, log_reading, report_issue,
}
