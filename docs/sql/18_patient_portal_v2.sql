-- 18_patient_portal_v2.sql  — run in Supabase → SQL editor (after 17_patient_portal_and_networks.sql and the NCD / maternity migrations).
-- Adds: profile photo + language + SMS-reminder preference, patient requests inbox (profile changes, photos, refills,
-- "something is wrong" messages), home readings, reminder de-duplication, a private photo bucket, new portal settings,
-- and the staff "decide request" function. Safe to run twice.

begin;

-- ─────────────────────────────────────────────────────────────────────────────
-- 0. Resolve every facility the signed-in user belongs to using the same membership check as portal_settings.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.portal_my_hospitals() returns setof text
language sql stable security definer set search_path = public as $$
  select h.id::text from public.hospitals h where public.pay_is_member(h.id)
$$;
revoke all on function public.portal_my_hospitals() from public;
grant execute on function public.portal_my_hospitals() to authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Columns on existing tables
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.patients
  add column if not exists photo_path text,
  add column if not exists portal_language text not null default 'en',
  add column if not exists portal_reminders boolean not null default true;

alter table public.portal_settings
  add column if not exists show_maternal boolean not null default true,
  add column if not exists show_chronic boolean not null default true,
  add column if not exists allow_photos boolean not null default true,
  add column if not exists allow_profile_edits boolean not null default true,
  add column if not exists allow_readings boolean not null default true,
  -- Long-term-care conditions that never appear in the portal or in SMS (codes as used in ncd_enrolments.condition_code)
  add column if not exists sensitive_conditions text[] not null default array['hiv','tb','mental'];

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. New tables (id column types are copied from your patients table, so this works for uuid or bigint ids)
-- ─────────────────────────────────────────────────────────────────────────────
do $$
declare hid text; pid text;
begin
  select format_type(atttypid, atttypmod) into hid from pg_attribute
   where attrelid = 'public.patients'::regclass and attname = 'hospital_id' and not attisdropped;
  select format_type(atttypid, atttypmod) into pid from pg_attribute
   where attrelid = 'public.patients'::regclass and attname = 'id' and not attisdropped;

  -- What patients send to the hospital. Staff decide them in Settings → Patient portal → Requests.
  execute format($f$
    create table if not exists public.portal_requests (
      id uuid primary key default gen_random_uuid(),
      hospital_id %1$s not null,
      patient_id %2$s not null references public.patients(id) on delete cascade,
      kind text not null check (kind in ('profile_change','photo','refill','message')),
      status text not null default 'pending' check (status in ('pending','approved','rejected','done','superseded')),
      payload jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now(),
      decided_at timestamptz,
      decided_by uuid,
      decision_note text
    )$f$, hid, pid);

  -- Readings patients type in at home (kept apart from the clinical record until a clinician looks at them).
  execute format($f$
    create table if not exists public.portal_readings (
      id uuid primary key default gen_random_uuid(),
      hospital_id %1$s not null,
      patient_id %2$s not null references public.patients(id) on delete cascade,
      enrolment_id text,
      taken_at timestamptz not null default now(),
      readings jsonb not null,
      reviewed_at timestamptz
    )$f$, hid, pid);

  -- So the daily SMS job never sends the same reminder twice.
  execute format($f$
    create table if not exists public.portal_reminder_log (
      id uuid primary key default gen_random_uuid(),
      patient_id %1$s not null,
      kind text not null,
      ref_date date not null,
      sent_at timestamptz not null default now(),
      unique (patient_id, kind, ref_date)
    )$f$, pid);
end $$;

create index if not exists portal_requests_inbox on public.portal_requests (hospital_id, status, created_at desc);
create index if not exists portal_requests_patient on public.portal_requests (patient_id, kind, status);
create index if not exists portal_readings_patient on public.portal_readings (patient_id, taken_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Row-level security. Patients never touch these tables: the patient-portal edge function (service role) writes
--    them. Staff can read their own hospital's rows and decide requests only through the function in section 4.
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.portal_requests enable row level security;
alter table public.portal_readings enable row level security;
alter table public.portal_reminder_log enable row level security;
revoke all on public.portal_requests, public.portal_readings, public.portal_reminder_log from anon, authenticated;
grant select on public.portal_requests, public.portal_readings to authenticated;
grant all on public.portal_requests, public.portal_readings, public.portal_reminder_log to service_role;

drop policy if exists portal_requests_staff_read on public.portal_requests;
create policy portal_requests_staff_read on public.portal_requests for select to authenticated
  using (hospital_id::text in (select public.portal_my_hospitals()));

drop policy if exists portal_readings_staff_read on public.portal_readings;
create policy portal_readings_staff_read on public.portal_readings for select to authenticated
  using (hospital_id::text in (select public.portal_my_hospitals()));

create or replace function public.portal_reading_review(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_hospital uuid;
begin
  select public.ref_try_uuid(hospital_id::text) into v_hospital from public.portal_readings where id = p_id for update;
  if v_hospital is null or not public.pay_is_member(v_hospital) then raise exception 'Not allowed'; end if;
  update public.portal_readings set reviewed_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.portal_reading_review(uuid) from public;
grant execute on function public.portal_reading_review(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Staff decide a request. Approving a profile change or photo writes it to the patient record.
--    refill / message requests are marked "done" when someone has dealt with them.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.portal_request_decide(p_id uuid, p_decision text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.portal_requests; c jsonb;
begin
  select * into r from public.portal_requests where id = p_id for update;
  if not found then raise exception 'Request not found'; end if;
  if r.hospital_id::text not in (select public.portal_my_hospitals()) then raise exception 'Not allowed'; end if;
  if r.status <> 'pending' then raise exception 'This request was already decided'; end if;
  if p_decision not in ('approved','rejected','done') then raise exception 'Bad decision'; end if;
  if r.kind in ('refill','message') and p_decision = 'approved' then p_decision := 'done'; end if;
  if r.kind in ('profile_change','photo') and p_decision = 'done' then p_decision := 'approved'; end if;

  if p_decision = 'approved' and r.kind = 'profile_change' then
    c := coalesce(r.payload->'changes', '{}'::jsonb);
    update public.patients set
      phone2   = case when c ? 'phone2'  then nullif(c->>'phone2','')  else phone2 end,
      address  = case when c ? 'address' then nullif(c->>'address','') else address end,
      next_of_kin_name  = case when c ? 'next_of_kin_name' then nullif(c->>'next_of_kin_name','') else next_of_kin_name end,
      next_of_kin       = case when c ? 'next_of_kin_name' then nullif(c->>'next_of_kin_name','') else next_of_kin end,
      next_of_kin_phone = case when c ? 'next_of_kin_phone' then nullif(c->>'next_of_kin_phone','') else next_of_kin_phone end,
      next_of_kin_relationship = case when c ? 'next_of_kin_relationship' then nullif(c->>'next_of_kin_relationship','') else next_of_kin_relationship end
    where id = r.patient_id;
  elsif p_decision = 'approved' and r.kind = 'photo' then
    update public.patients set photo_path = r.payload->>'path' where id = r.patient_id;
  end if;

  update public.portal_requests
     set status = p_decision, decided_at = now(), decided_by = auth.uid(), decision_note = nullif(p_note,'')
   where id = p_id;
  return jsonb_build_object('ok', true, 'status', p_decision);
end $$;
revoke all on function public.portal_request_decide(uuid, text, text) from public;
grant execute on function public.portal_request_decide(uuid, text, text) to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Private photo bucket. Files live at <hospital_id>/<patient_id>/<uuid>.jpg. Nobody gets a public link:
--    staff see photos through short-lived signed links, patients through the edge function.
-- ─────────────────────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public) values ('portal-photos', 'portal-photos', false)
on conflict (id) do nothing;

drop policy if exists portal_photos_staff_read on storage.objects;
create policy portal_photos_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'portal-photos' and (storage.foldername(name))[1] in (select public.portal_my_hospitals()));

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Daily SMS reminders (optional). After deploying the portal-reminders edge function and setting its CRON_SECRET,
--    schedule it for 08:00 Nairobi time (05:00 UTC). Needs the pg_cron and pg_net extensions (Database → Extensions).
--    Replace <project-ref> and <cron-secret>, then uncomment.
-- ─────────────────────────────────────────────────────────────────────────────
-- select cron.schedule('portal-reminders-daily', '0 5 * * *', $$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/portal-reminders',
--     headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<cron-secret>'),
--     body := '{}'::jsonb);
-- $$);

notify pgrst, 'reload schema';

commit;
