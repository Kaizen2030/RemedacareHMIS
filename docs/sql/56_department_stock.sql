-- =============================================================================
-- RemedacareHMS - MANY PHARMACIES AND DEPARTMENT STOCK
-- Generated from supabase/migrations/20270104000000_department_stock.sql - do not edit by hand.
-- Paste the whole file into SQL Editor, Run. The result must say OK.
-- One transaction: if anything fails, nothing changes. Safe to run again.
-- =============================================================================

begin;

do $$ begin
  if to_regclass('public.hospital_users') is null or to_regclass('public.pharmacy_inventory') is null or to_regclass('public.invoices') is null then
    raise exception 'This is not the RemedacareHMS database. Nothing was changed.';
  end if;
  if to_regclass('public.ward_stock') is null or to_regclass('public.cd_register') is null then
    raise exception 'Run docs/sql/26_pharmacy_controls.sql first. Nothing was changed.';
  end if;
  if to_regclass('public.pharmacy_stock_movements') is null then
    raise exception 'Run docs/sql/54_inventory_stock_log.sql first. Nothing was changed.';
  end if;
end $$;
-- Many pharmacies and department stock. Main pharmacy (pharmacy_inventory) supplies satellite pharmacies and departments
-- (wards, emergency, theatre, OPD...), each with its own stock, batches and expiry dates in ward_stock. Stock travels as a
-- request or a send, leaves the source first-expiry-first-out, and only counts at the other end when someone else there
-- confirms what arrived. Any clinician may request or give: treatment comes first, and the charge goes on the patient's
-- unpaid bill by itself. stock_flow() compares what should be left with what was counted.
-- Extends 20261208000000_pharmacy_controls.sql. If that file is ever run again, run this one again after it.

create table if not exists public.stock_locations (
  id          uuid primary key default gen_random_uuid(),
  hospital_id uuid not null,
  name        text not null check (length(trim(name)) between 2 and 80),
  kind        text not null default 'department' check (kind in ('satellite', 'department')),
  departments text[] not null default '{}',          -- satellite: prescriptions from these departments come to its queue
  active      boolean not null default true,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);
create unique index if not exists stock_locations_name on public.stock_locations(hospital_id, lower(name));

create table if not exists public.ward_stock_batches (
  id            uuid primary key default gen_random_uuid(),
  hospital_id   uuid not null,
  ward_stock_id uuid not null references public.ward_stock(id) on delete cascade,
  batch_id      uuid,                                -- drug_batches row it came from
  batch_number  text,
  expiry_date   date,
  quantity      numeric not null default 0 check (quantity >= 0)
);
create index if not exists ward_stock_batches_item on public.ward_stock_batches(ward_stock_id, expiry_date);

alter table public.ward_stock add column if not exists bill_patient boolean not null default true;   -- false: gloves, syringes...

alter table public.ward_stock_moves drop constraint if exists ward_stock_moves_kind_check;
alter table public.ward_stock_moves add constraint ward_stock_moves_kind_check check (kind in
  ('topup', 'use', 'dispense', 'return', 'transfer_out', 'recalled', 'expired', 'wasted', 'count', 'reverse'));
alter table public.ward_stock_moves
  add column if not exists visit_id uuid,
  add column if not exists patient_label text,
  add column if not exists prescription_id text,
  add column if not exists ordered_by text,
  add column if not exists order_status text,
  add column if not exists signed_by uuid,
  add column if not exists signed_by_name text,
  add column if not exists signed_at timestamptz,
  add column if not exists performed_by_name text,
  add column if not exists batches jsonb not null default '[]',
  add column if not exists unit_price numeric,
  add column if not exists amount numeric,
  add column if not exists billing text,
  add column if not exists invoice_id uuid,
  add column if not exists request_id uuid,
  add column if not exists reversed_by bigint,
  add column if not exists reverses bigint;
create index if not exists ward_stock_moves_day on public.ward_stock_moves(hospital_id, created_at desc);

alter table public.ward_topup_requests
  add column if not exists from_location text not null default 'Main pharmacy',
  add column if not exists kind text not null default 'request',
  add column if not exists urgency text not null default 'routine',
  add column if not exists patient_id uuid,
  add column if not exists visit_id uuid,
  add column if not exists requested_by_name text,
  add column if not exists requested_role text,
  add column if not exists issued_by_name text,
  add column if not exists received_by_name text,
  add column if not exists shortage boolean not null default false,
  add column if not exists cancel_reason text;
alter table public.ward_topup_requests drop constraint if exists ward_topup_requests_kind_check;
alter table public.ward_topup_requests add constraint ward_topup_requests_kind_check check (kind in ('request', 'send', 'return'));
alter table public.ward_topup_requests drop constraint if exists ward_topup_requests_urgency_check;
alter table public.ward_topup_requests add constraint ward_topup_requests_urgency_check check (urgency in ('routine', 'urgent', 'emergency'));

-- Stock already on wards: a location for each ward, and one batch line of unknown expiry
insert into public.stock_locations(hospital_id, name)
  select hospital_id, min(trim(ward)) from public.ward_stock where length(trim(ward)) between 2 and 80 group by hospital_id, lower(trim(ward))
  on conflict do nothing;
insert into public.ward_stock_batches(hospital_id, ward_stock_id, quantity)
  select w.hospital_id, w.id, w.quantity from public.ward_stock w
   where w.quantity > 0 and not exists (select 1 from public.ward_stock_batches b where b.ward_stock_id = w.id);

-- ---------------------------------------------------------------- helpers (not callable from the app)
-- Everyone who treats patients, whatever their exact job title. Reception, finance, HR and the mortuary stay out.
create or replace function public.stock_can_access(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.clin_can_access(p_hospital) or coalesce((select c.member and c.staff_active and c.canonical = 'unknown'
      and lower(coalesce(c.raw_role, '')) ~ '(anaesth|anesth|dentist|dental|consultant|^specialist|registrar|\mintern\M|medical officer|practitioner|obstet|gyna?ec|paediat|pediat|oncolog|microbiolog|sonograph|radiograph|theatre|paramedic)'
      and lower(coalesce(c.raw_role, '')) !~ '(\mhr\M|human resource|mortuary)'
    from public.pay_user_context(p_hospital, auth.uid()) c), false)
$$;

create or replace function public.stock_prescriber(p_hospital uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select c.member and c.staff_active and (c.canonical = 'admin' or (lower(coalesce(c.raw_role, '')) ~
      '(doctor|physician|consultant|^specialist|registrar|\mintern\M|medical officer|clinical officer|practitioner|surgeon|anaesth|anesth|dentist|obstet|gyna?ec|paediat|pediat|oncolog)'
      and not (lower(coalesce(c.raw_role, '')) ~ '(pharm|lab|nurs|midwi)' and lower(coalesce(c.raw_role, '')) !~ '(practitioner|anaesth|anesth)')))
    from public.pay_user_context(p_hospital, auth.uid()) c), false)
$$;

-- The exact name of a location; wards with no stock yet get their location on first use
create or replace function public.stock_place(p_hospital uuid, p_name text)
returns text language plpgsql security definer set search_path = public as $$
declare n text := trim(coalesce(p_name, '')); v text; known boolean := false;
begin
  if lower(n) in ('', 'pharmacy', 'main pharmacy', 'main store') then return 'Main pharmacy'; end if;
  select name into v from public.stock_locations where hospital_id = p_hospital and lower(name) = lower(n) and active;
  if v is not null then return v; end if;
  if to_regclass('public.wards') is not null then
    execute 'select name from public.wards where hospital_id = $1 and lower(trim(name)) = lower($2) limit 1' into v using p_hospital, n;
  end if;
  if v is null then raise exception '% is not a stock location. The pharmacy adds it under Locations.', n; end if;
  insert into public.stock_locations(hospital_id, name) values (p_hospital, trim(v)) on conflict do nothing;
  select name, active into v, known from public.stock_locations where hospital_id = p_hospital and lower(name) = lower(n);
  if not known then raise exception '% is closed as a stock location', v; end if;
  return v;
end $$;

create or replace function public.stock_is_satellite(p_hospital uuid, p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.stock_locations where hospital_id = p_hospital and lower(name) = lower(p_name) and kind = 'satellite')
$$;

create or replace function public.stock_row(p_hospital uuid, p_location text, p_inventory uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into public.ward_stock(hospital_id, ward, inventory_id) values (p_hospital, p_location, p_inventory)
    on conflict (hospital_id, ward, inventory_id) do nothing;
  select id into v from public.ward_stock where hospital_id = p_hospital and ward = p_location and inventory_id = p_inventory;
  return v;
end $$;

create or replace function public.stock_notify(p_hospital uuid, p_title text, p_message text, p_payload jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  execute 'insert into public.notifications(hospital_id, notification_type, title, message, target_path, payload_json) values ($1, ''alert'', $2, $3, ''/pharmacy-controls'', $4)'
    using p_hospital, p_title, p_message, p_payload;
exception when others then raise warning 'stock notification skipped: %', sqlerrm;
end $$;

-- A line in the controlled-drug register, only for controlled medicines
create or replace function public.stock_cd(p_hospital uuid, p_inventory uuid, p_location text, p_type text, p_qty numeric, p_patient uuid, p_prescriber text,
  p_counterpart text, p_reason text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.pharmacy_inventory i where i.id = p_inventory and i.controlled_drug) then return; end if;
  insert into public.cd_register(hospital_id, inventory_id, location, entry_type, quantity, patient_id, prescriber, counterpart, reason, recorded_by_name)
  values (p_hospital, p_inventory, case when p_location = 'Main pharmacy' then 'Pharmacy' else p_location end, p_type, p_qty, p_patient, p_prescriber, p_counterpart, p_reason, p_name);
end $$;

-- The register's side of stock going from one place to another. Between departments it passes through the pharmacy register.
create or replace function public.stock_cd_transfer(p_hospital uuid, p_inventory uuid, p_from text, p_to text, p_qty numeric, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_from <> 'Main pharmacy' then perform public.stock_cd(p_hospital, p_inventory, p_from, 'return_to_pharmacy', p_qty, null, null, p_to, null, p_name); end if;
  if p_to <> 'Main pharmacy' then perform public.stock_cd(p_hospital, p_inventory, 'Main pharmacy', 'issue_ward', p_qty, null, null, p_to, null, p_name); end if;
end $$;

-- Two entries in the same instant would leave "the latest balance" to chance: each entry is later than the one before
create or replace function public.cd_register_order()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.created_at := greatest(new.created_at, (select max(r.created_at) + interval '1 microsecond' from public.cd_register r
    where r.hospital_id = new.hospital_id and r.inventory_id = new.inventory_id and lower(r.location) = lower(new.location)));
  return new;
end $$;
drop trigger if exists trg_cd_register_order on public.cd_register;
create trigger trg_cd_register_order before insert on public.cd_register for each row execute function public.cd_register_order();   -- fires after trg_cd_register_before

-- ---------------------------------------------------------------- every change of department stock passes here
create or replace function public.ward_stock_before()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv jsonb;
begin
  if tg_op = 'INSERT' then
    select to_jsonb(i) into inv from public.pharmacy_inventory i where i.id = new.inventory_id;
    if inv is null or (inv->>'hospital_id')::uuid is distinct from new.hospital_id then raise exception 'Medicine not found'; end if;
    new.ward := trim(new.ward);
    if lower(new.ward) in ('pharmacy', 'main pharmacy', 'main store') then raise exception 'Main pharmacy stock is kept in Drug Inventory'; end if;
    insert into public.stock_locations(hospital_id, name) values (new.hospital_id, new.ward) on conflict do nothing;
    new.drug_name := inv->>'drug_name';
    new.quantity := 0;                         -- stock only arrives through a top-up
  else
    if new.quantity is distinct from old.quantity and coalesce(current_setting('app.ward_move', true), '') <> 'on' then
      raise exception 'Ward stock changes only through top-ups, use, returns and counts';
    end if;
    if (new.hospital_id, new.ward, new.inventory_id) is distinct from (old.hospital_id, old.ward, old.inventory_id) then
      raise exception 'A stock line cannot be moved to another place: send the stock there';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.ward_stock_moves_before()
returns trigger language plpgsql security definer set search_path = public as $$
declare ws public.ward_stock; bal numeric; flow boolean := coalesce(current_setting('app.ward_flow', true), '') = 'on';
        b record; l jsonb; need numeric; take numeric; alloc jsonb := '[]'; into_stock boolean;
begin
  select * into ws from public.ward_stock where id = new.ward_stock_id for update;
  if ws.id is null then raise exception 'Ward stock item not found'; end if;
  new.hospital_id := ws.hospital_id;
  new.performed_by := coalesce(auth.uid(), new.performed_by);
  if not flow then
    if new.kind = 'topup' then raise exception 'Top-ups arrive through a pharmacy top-up request'; end if;
    if new.kind not in ('use', 'expired', 'count') then raise exception 'Record this from Department stock'; end if;
    new.batches := '[]'; new.unit_price := null; new.amount := null; new.invoice_id := null; new.request_id := null; new.order_status := null;
    new.signed_by := null; new.signed_by_name := null; new.signed_at := null; new.reversed_by := null; new.reverses := null; new.created_at := now();
    new.billing := case when new.kind = 'use' then case when new.patient_id is null then 'no_patient' else 'not_billed' end end;
  end if;
  into_stock := new.kind in ('topup', 'recalled', 'reverse');
  if new.kind = 'count' then
    if new.quantity < 0 then raise exception 'The count cannot be negative'; end if;
    new.variance := new.quantity - ws.quantity;
    if new.variance <> 0 and coalesce(trim(new.reason), '') = '' then raise exception 'The count (%) differs from the book balance (%): give the reason', new.quantity, ws.quantity; end if;
    bal := new.quantity;
    into_stock := new.variance > 0;
    need := abs(new.variance);
  else
    if new.quantity <= 0 then raise exception 'Quantity must be more than zero'; end if;
    need := new.quantity;
    bal := ws.quantity + case when into_stock then need else -need end;
    if bal < 0 then raise exception 'Only % of % on the ward', ws.quantity, ws.drug_name; end if;
    if new.kind = 'expired' and coalesce(trim(new.reason), '') = '' then new.reason := 'expired'; end if;
  end if;

  if into_stock then
    for l in select * from jsonb_array_elements(case when jsonb_array_length(new.batches) > 0 then new.batches else jsonb_build_array(jsonb_build_object('quantity', need)) end) loop
      update public.ward_stock_batches set quantity = quantity + (l->>'quantity')::numeric
       where id = (select x.id from public.ward_stock_batches x where x.ward_stock_id = ws.id and x.batch_number is not distinct from l->>'batch_number'
                      and x.expiry_date is not distinct from (l->>'expiry_date')::date limit 1);
      if not found then
        insert into public.ward_stock_batches(hospital_id, ward_stock_id, batch_id, batch_number, expiry_date, quantity)
        values (ws.hospital_id, ws.id, (l->>'batch_id')::uuid, l->>'batch_number', (l->>'expiry_date')::date, (l->>'quantity')::numeric);
      end if;
    end loop;
  elsif need > 0 then
    for b in select * from public.ward_stock_batches where ward_stock_id = ws.id and quantity > 0
                and (new.kind not in ('use', 'dispense', 'transfer_out') or expiry_date is null or expiry_date >= current_date)
              order by expiry_date nulls last, id for update loop
      exit when need <= 0;
      take := least(need, b.quantity);
      update public.ward_stock_batches set quantity = quantity - take where id = b.id;
      alloc := alloc || jsonb_build_object('batch_id', b.batch_id, 'batch_number', b.batch_number, 'expiry_date', b.expiry_date, 'quantity', take);
      need := need - take;
    end loop;
    if need > 0 then raise exception '% on % has expired: only % can be used. Remove the expired stock and ask the pharmacy for more', ws.drug_name, ws.ward, new.quantity - need; end if;
    new.batches := alloc;
  end if;

  new.balance_after := bal;
  perform set_config('app.ward_move', 'on', true);
  update public.ward_stock set quantity = bal where id = ws.id;
  perform set_config('app.ward_move', 'off', true);
  return new;
end $$;

create or replace function public.ward_stock_moves_immutable()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('app.ward_flow', true), '') = 'on'
     and (new.ward_stock_id, new.kind, new.quantity, new.balance_after, new.created_at) is not distinct from (old.ward_stock_id, old.kind, old.quantity, old.balance_after, old.created_at) then
    return new;
  end if;
  raise exception 'Ward stock movements cannot be changed; record a count with the reason';
end $$;

-- ---------------------------------------------------------------- moving stock between places
create or replace function public.stock_take(p_hospital uuid, p_from text, p_inventory uuid, p_qty numeric, p_to text, p_request uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.ward_stock_moves; r jsonb;
begin
  if p_from = 'Main pharmacy' then
    perform set_config('app.stock_reason', 'Sent to ' || p_to, true);
    r := public.pharmacy_fefo_issue(p_inventory, p_qty, 'Sent to ' || p_to);
    perform set_config('app.stock_reason', '', true);
    return r->'batches';
  end if;
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, request_id, reference, performed_by_name)
  values (p_hospital, public.stock_row(p_hospital, p_from, p_inventory), case when p_to = 'Main pharmacy' then 'return' else 'transfer_out' end, p_qty, p_request, 'To ' || p_to, p_name)
  returning * into m;
  return m.batches;
end $$;

create or replace function public.stock_put(p_hospital uuid, p_to text, p_inventory uuid, p_qty numeric, p_batches jsonb, p_kind text, p_from text, p_request uuid, p_name text)
returns void language plpgsql security definer set search_path = public as $$
declare l jsonb;
begin
  if p_to = 'Main pharmacy' then
    for l in select * from jsonb_array_elements(coalesce(p_batches, '[]')) loop
      if l->>'batch_id' is not null then
        update public.drug_batches set quantity_remaining = coalesce(quantity_remaining, 0) + (l->>'quantity')::numeric, last_change_reason = 'return from ' || p_from where id = (l->>'batch_id')::uuid;
      end if;
    end loop;
    perform set_config('app.stock_reason', 'Returned from ' || p_from, true);
    update public.pharmacy_inventory set quantity_in_stock = quantity_in_stock + p_qty where id = p_inventory and hospital_id = p_hospital;
    perform set_config('app.stock_reason', '', true);
  else
    insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, batches, request_id, reference, performed_by_name)
    values (p_hospital, public.stock_row(p_hospital, p_to, p_inventory), p_kind, p_qty, coalesce(p_batches, '[]'), p_request, 'From ' || p_from, p_name);
  end if;
end $$;

-- Part of an allocation, earliest batches first; what no batch covers travels without a batch number
create or replace function public.stock_split(p_batches jsonb, p_qty numeric)
returns jsonb language plpgsql immutable as $$
declare l jsonb; need numeric := p_qty; t numeric; r jsonb := '[]';
begin
  for l in select * from jsonb_array_elements(coalesce(p_batches, '[]')) loop
    exit when need <= 0;
    t := least(need, (l->>'quantity')::numeric);
    r := r || (l || jsonb_build_object('quantity', t));
    need := need - t;
  end loop;
  if need > 0 then r := r || jsonb_build_object('quantity', need); end if;
  return r;
end $$;

create or replace function public.stock_may_issue(p_hospital uuid, p_from text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_from = 'Main pharmacy' or public.stock_is_satellite(p_hospital, p_from) then public.pharm_is_staff(p_hospital) else public.stock_can_access(p_hospital) end
$$;

-- Lines as asked by a person: [{inventory_id, quantity}] -> checked lines ready to issue
create or replace function public.stock_lines(p_hospital uuid, p_to text, p_lines jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l record; r jsonb := '[]'; v_name text;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then raise exception 'Choose at least one medicine'; end if;
  for l in select (x->>'inventory_id')::uuid inv, sum((x->>'quantity')::numeric) q from jsonb_array_elements(p_lines) x group by 1 loop
    select i.drug_name into v_name from public.pharmacy_inventory i where i.id = l.inv and i.hospital_id = p_hospital;
    if v_name is null then raise exception 'Medicine not found'; end if;
    if l.q is null or l.q <= 0 then raise exception 'Enter the quantity of %', v_name; end if;
    r := r || jsonb_build_object('inventory_id', l.inv, 'drug_name', v_name, 'requested', l.q, 'issued', 0,
      'ward_stock_id', case when p_to <> 'Main pharmacy' then public.stock_row(p_hospital, p_to, l.inv) end);
  end loop;
  if jsonb_array_length(r) = 0 then raise exception 'Choose at least one medicine'; end if;
  return r;
end $$;

create or replace function public.stock_issue_apply(p_request uuid, p_issued jsonb, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ward_topup_requests; l jsonb; q numeric; total numeric := 0; alloc jsonb; out_lines jsonb := '[]';
begin
  select * into r from public.ward_topup_requests where id = p_request for update;
  perform set_config('app.ward_topup', 'on', true); perform set_config('app.ward_flow', 'on', true);
  for l in select * from jsonb_array_elements(r.lines) loop
    q := case when p_issued is null then (l->>'requested')::numeric else coalesce((p_issued->>(l->>'inventory_id'))::numeric, 0) end;
    if q < 0 then raise exception 'Issued quantity cannot be negative'; end if;
    alloc := '[]';
    if q > 0 then
      alloc := public.stock_take(r.hospital_id, r.from_location, (l->>'inventory_id')::uuid, q, r.ward, r.id, p_name);
      perform public.stock_cd_transfer(r.hospital_id, (l->>'inventory_id')::uuid, r.from_location, r.ward, q, p_name);
      total := total + q;
    end if;
    out_lines := out_lines || (l || jsonb_build_object('issued', q, 'batches', alloc));
  end loop;
  if total = 0 then raise exception 'Nothing to send. Cancel the request and give the reason instead'; end if;
  update public.ward_topup_requests set lines = out_lines, status = 'issued', issued_by = auth.uid(), issued_at = now(), issued_by_name = p_name where id = r.id;
  perform set_config('app.ward_topup', 'off', true); perform set_config('app.ward_flow', 'off', true);
  return jsonb_build_object('lines', out_lines);
end $$;

-- Anyone who treats patients asks: doctors, clinical officers, nurses, midwives, theatre, laboratory, satellite pharmacists.
create or replace function public.stock_request_create(p_hospital uuid, p_to text, p_lines jsonb, p_urgency text default 'routine', p_patient uuid default null,
  p_visit uuid default null, p_note text default null, p_from text default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_to text; v_from text; v_id uuid; v_role text; v_lines jsonb;
begin
  if not public.stock_can_access(p_hospital) then raise exception 'Only clinical staff can request medicines'; end if;
  v_to := public.stock_place(p_hospital, p_to); v_from := public.stock_place(p_hospital, p_from);
  if v_to = v_from then raise exception 'Choose two different places'; end if;
  if v_to = 'Main pharmacy' then raise exception 'The main pharmacy orders through Procurement'; end if;
  if p_patient is not null and not exists (select 1 from public.patients where id = p_patient and hospital_id = p_hospital) then raise exception 'Patient not found'; end if;
  select raw_role into v_role from public.pay_user_context(p_hospital, auth.uid());
  v_lines := public.stock_lines(p_hospital, v_to, p_lines);
  insert into public.ward_topup_requests(hospital_id, ward, from_location, lines, urgency, patient_id, visit_id, notes, requested_by_name, requested_role)
  values (p_hospital, v_to, v_from, v_lines, coalesce(p_urgency, 'routine'), p_patient, p_visit, nullif(trim(p_note), ''), nullif(trim(p_name), ''), v_role) returning id into v_id;
  perform public.stock_notify(p_hospital, case p_urgency when 'emergency' then 'EMERGENCY drug request' when 'urgent' then 'Urgent drug request' else 'Drug request' end || ': ' || v_to,
    (select string_agg((x->>'drug_name') || ' x ' || (x->>'requested'), ', ') from jsonb_array_elements(v_lines) x), jsonb_build_object('request_id', v_id));
  return v_id;
end $$;

create or replace function public.stock_request_issue(p_request uuid, p_issued jsonb default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ward_topup_requests;
begin
  select * into r from public.ward_topup_requests where id = p_request for update;
  if r.id is null or not public.stock_can_access(r.hospital_id) then raise exception 'Request not found'; end if;
  if not public.stock_may_issue(r.hospital_id, r.from_location) then raise exception 'Only pharmacy staff can issue ward stock'; end if;
  if r.status <> 'requested' then raise exception 'This request has already been %', r.status; end if;
  return public.stock_issue_apply(p_request, p_issued, nullif(trim(p_name), ''));
end $$;

-- Send without being asked, lend to another department, or (to the main pharmacy) return
create or replace function public.stock_send(p_hospital uuid, p_from text, p_to text, p_lines jsonb, p_note text default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_to text; v_from text; v_id uuid;
begin
  if not public.stock_can_access(p_hospital) then raise exception 'Only clinical staff can move medicines'; end if;
  v_to := public.stock_place(p_hospital, p_to); v_from := public.stock_place(p_hospital, p_from);
  if v_to = v_from then raise exception 'Choose two different places'; end if;
  if not public.stock_may_issue(p_hospital, v_from) then raise exception 'Only pharmacy staff can send stock from %', v_from; end if;
  if v_to = 'Main pharmacy' and coalesce(trim(p_note), '') = '' then raise exception 'Say why it is being returned'; end if;
  insert into public.ward_topup_requests(hospital_id, ward, from_location, lines, kind, notes, requested_by_name)
  values (p_hospital, v_to, v_from, public.stock_lines(p_hospital, v_to, p_lines), case when v_to = 'Main pharmacy' then 'return' else 'send' end, nullif(trim(p_note), ''), nullif(trim(p_name), ''))
  returning id into v_id;
  perform public.stock_issue_apply(v_id, null, nullif(trim(p_name), ''));
  perform public.stock_notify(p_hospital, 'Stock on the way: ' || v_to, 'From ' || v_from || '. Count it and confirm what arrived.', jsonb_build_object('request_id', v_id));
  return v_id;
end $$;

-- p_received = {"<inventory_id>": qty}; leave it out when everything arrived
create or replace function public.stock_receive(p_request uuid, p_received jsonb default null, p_note text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.ward_topup_requests; l jsonb; sent numeric; got numeric; out_lines jsonb := '[]'; short boolean := false; what text := '';
begin
  select * into r from public.ward_topup_requests where id = p_request for update;
  if r.id is null or not public.stock_can_access(r.hospital_id) then raise exception 'Request not found'; end if;
  if r.status <> 'issued' then raise exception 'Only issued requests can be received'; end if;
  if (r.ward = 'Main pharmacy' or public.stock_is_satellite(r.hospital_id, r.ward)) and not public.pharm_is_staff(r.hospital_id) then raise exception 'Only pharmacy staff can receive stock at %', r.ward; end if;
  if r.issued_by = auth.uid() and (select canonical from public.pay_user_context(r.hospital_id, auth.uid())) <> 'admin' then
    raise exception 'The person who sent the stock cannot also confirm that it arrived';
  end if;
  perform set_config('app.ward_topup', 'on', true); perform set_config('app.ward_flow', 'on', true);
  for l in select * from jsonb_array_elements(r.lines) loop
    sent := coalesce((l->>'issued')::numeric, 0);
    got := case when p_received is null then sent else coalesce((p_received->>(l->>'inventory_id'))::numeric, sent) end;
    if got < 0 or got > sent then raise exception '%: % was sent, so between 0 and % can arrive', l->>'drug_name', sent, sent; end if;
    if got < sent then
      if exists (select 1 from public.pharmacy_inventory i where i.id = (l->>'inventory_id')::uuid and i.controlled_drug) then
        raise exception '% is a controlled medicine and the amount does not match. Do not receive it: call the pharmacist, who cancels this delivery and recounts', l->>'drug_name';
      end if;
      if coalesce(trim(p_note), '') = '' then raise exception 'Less arrived than was sent: write what happened'; end if;
      short := true; what := what || (l->>'drug_name') || ' ' || (sent - got) || ' short. ';
    end if;
    if got > 0 then
      perform public.stock_put(r.hospital_id, r.ward, (l->>'inventory_id')::uuid, got, public.stock_split(l->'batches', got), 'topup', r.from_location, r.id, nullif(trim(p_name), ''));
    end if;
    out_lines := out_lines || (l || jsonb_build_object('received', got));
  end loop;
  update public.ward_topup_requests set status = 'received', received_by = auth.uid(), received_at = now(), received_by_name = nullif(trim(p_name), ''), lines = out_lines, shortage = short,
    notes = nullif(concat_ws(' | ', notes, case when short then 'Short: ' || trim(p_note) end), '') where id = r.id;
  perform set_config('app.ward_topup', 'off', true); perform set_config('app.ward_flow', 'off', true);
  if short then perform public.stock_notify(r.hospital_id, 'Stock missing on the way: ' || r.ward, what || trim(p_note), jsonb_build_object('request_id', r.id)); end if;
  return jsonb_build_object('ok', true, 'shortage', short);
end $$;

-- Before it is sent: the request is refused or withdrawn. On the way: everything goes back to where it came from.
create or replace function public.stock_cancel(p_request uuid, p_reason text, p_name text default null)
returns void language plpgsql security definer set search_path = public as $$
declare r public.ward_topup_requests; l jsonb; q numeric;
begin
  select * into r from public.ward_topup_requests where id = p_request for update;
  if r.id is null or not public.stock_can_access(r.hospital_id) then raise exception 'Request not found'; end if;
  if r.status not in ('requested', 'issued') then raise exception 'This request has already been %', r.status; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Give the reason'; end if;
  if not (public.pharm_is_staff(r.hospital_id) or r.issued_by = auth.uid() or (r.status = 'requested' and r.requested_by = auth.uid())) then
    raise exception 'Only the pharmacy or the person who sent it can cancel this';
  end if;
  perform set_config('app.ward_topup', 'on', true); perform set_config('app.ward_flow', 'on', true);
  if r.status = 'issued' then
    for l in select * from jsonb_array_elements(r.lines) loop
      q := coalesce((l->>'issued')::numeric, 0);
      continue when q <= 0;
      perform public.stock_put(r.hospital_id, r.from_location, (l->>'inventory_id')::uuid, q, public.stock_split(l->'batches', q), 'recalled', r.ward, r.id, nullif(trim(p_name), ''));
      perform public.stock_cd_transfer(r.hospital_id, (l->>'inventory_id')::uuid, r.ward, r.from_location, q, nullif(trim(p_name), ''));
    end loop;
  end if;
  update public.ward_topup_requests set status = 'cancelled', cancel_reason = trim(p_reason) where id = r.id;
  perform set_config('app.ward_topup', 'off', true); perform set_config('app.ward_flow', 'off', true);
end $$;

-- Older apps still call these three
create or replace function public.ward_topup_create(p_hospital uuid, p_ward text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_lines jsonb;
begin
  if not public.stock_can_access(p_hospital) then raise exception 'Only clinical staff can request ward stock'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('inventory_id', inventory_id, 'quantity', par_level - quantity)), '[]')
    into v_lines from public.ward_stock where hospital_id = p_hospital and lower(ward) = lower(trim(p_ward)) and active and quantity < par_level;
  if jsonb_array_length(v_lines) = 0 then raise exception 'Everything on % is at or above its par level', p_ward; end if;
  return public.stock_request_create(p_hospital, p_ward, v_lines);
end $$;

create or replace function public.ward_topup_issue(p_request uuid, p_issued jsonb, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  return public.stock_request_issue(p_request, (select jsonb_object_agg(l->>'inventory_id', coalesce((p_issued->>(l->>'ward_stock_id'))::numeric, 0))
    from public.ward_topup_requests r, jsonb_array_elements(r.lines) l where r.id = p_request), p_name);
end $$;

create or replace function public.ward_topup_receive(p_request uuid)
returns jsonb language sql security definer set search_path = public as $$ select public.stock_receive(p_request) $$;

-- ---------------------------------------------------------------- bills
-- Some databases were set up with invoices.balance_kes as a calculated column. The payments ledger and the app write it,
-- so there every new bill and every payment fails. Make it an ordinary column; every amount stays as it is.
do $$ begin
  if exists (select 1 from pg_attribute where attrelid = 'public.invoices'::regclass and attname = 'balance_kes' and attgenerated <> '') then
    alter table public.invoices alter column balance_kes drop expression;
  end if;
end $$;
-- The same databases have hand-made rules for which words status and payment_method may hold, and refuse words the system uses
-- (Pending, Partial, insurer names). Status gets one list: every word the system writes, plus whatever the bills already hold.
do $$
declare c record; v_words text;
begin
  for c in select k.conname from pg_constraint k where k.conrelid = 'public.invoices'::regclass and k.contype = 'c' and array_length(k.conkey, 1) = 1
      and (select a.attname from pg_attribute a where a.attrelid = k.conrelid and a.attnum = k.conkey[1]) in ('status', 'payment_method') loop
    execute format('alter table public.invoices drop constraint %I', c.conname);
  end loop;
  select string_agg(quote_literal(w), ', ' order by w) into v_words from (
    select unnest(array['Draft', 'Pending', 'Unpaid', 'Partial', 'Paid', 'Overdue', 'Cancelled', 'Approved', 'Submitted', 'Rejected', 'Refunded', 'Waived', 'Written Off', 'Void']) w
    union select distinct status::text from public.invoices where status is not null) s;
  if (select atttypid::regtype::text from pg_attribute where attrelid = 'public.invoices'::regclass and attname = 'status') in ('text', 'character varying') then
    execute format('alter table public.invoices add constraint invoices_status_check check (status in (%s))', v_words);
  end if;
end $$;
create or replace function public.invoices_fill_balance()
returns trigger language plpgsql as $$
begin
  if new.balance_kes is null then new.balance_kes := greatest(coalesce(new.amount_kes, 0) - coalesce(new.paid_kes, 0), 0); end if;
  return new;
end $$;
drop trigger if exists trg_invoices_fill_balance on public.invoices;
create trigger trg_invoices_fill_balance before insert on public.invoices for each row execute function public.invoices_fill_balance();

-- ---------------------------------------------------------------- giving to a patient: treat first, the bill follows
-- Adds the medicine to the patient's open, untouched department bill for this visit, or starts one.
create or replace function public.stock_bill(p_move bigint)
returns void language plpgsql security definer set search_path = public as $$
declare m public.ward_stock_moves; ws public.ward_stock; inv jsonb; price numeric; total numeric; line jsonb; v_lines jsonb; v_id uuid; v_type text; v_note text; payer jsonb; v_patient text;
begin
  select * into m from public.ward_stock_moves where id = p_move;
  select * into ws from public.ward_stock where id = m.ward_stock_id;
  select to_jsonb(i) into inv from public.pharmacy_inventory i where i.id = ws.inventory_id;
  price := coalesce(nullif((inv->>'selling_price')::numeric, 0), nullif((inv->>'piece_price_kes')::numeric, 0), 0);
  total := round(price * m.quantity, 2);
  perform set_config('app.ward_flow', 'on', true);
  if not ws.bill_patient or m.patient_id is null or total <= 0 then
    update public.ward_stock_moves set unit_price = price, amount = total,
      billing = case when not ws.bill_patient then 'not_billed' when m.patient_id is null then 'no_patient' else 'no_price' end where id = m.id;
    perform set_config('app.ward_flow', 'off', true);
    return;
  end if;
  line := jsonb_build_object('label', ws.drug_name, 'qty', m.quantity, 'unit_price', price, 'total', total, 'source', 'Ward', 'source_id', 'GIVEN-' || m.id, 'visit_id', m.visit_id,
    'location', ws.ward, 'given_at', m.created_at, 'given_by', m.performed_by_name, 'prescription_id', m.prescription_id);
  v_note := 'WF|Ward|DRUGS|' || coalesce(m.visit_id::text, '') || '|Medicines given in departments';
  select format_type(a.atttypid, null) into v_type from pg_attribute a where a.attrelid = 'public.invoices'::regclass and a.attname = 'services';
  perform pg_advisory_xact_lock(hashtext('dept-bill' || m.patient_id::text));
  select i.id, coalesce(nullif(i.services::text, ''), '[]')::jsonb into v_id, v_lines from public.invoices i
   where i.hospital_id = m.hospital_id and i.patient_id = m.patient_id and i.notes = v_note and i.status = 'Pending' and coalesce(i.paid_kes, 0) = 0
     and (m.visit_id is not null or i.created_at > now() - interval '24 hours')
   order by i.created_at desc limit 1 for update;
  if v_id is not null then
    execute format('update public.invoices set services = $1::%s, amount_kes = amount_kes + $2, balance_kes = amount_kes + $2 where id = $3', v_type) using (v_lines || line)::text, total, v_id;
  else
    -- Same payer (SHA, insurer, company) as the rest of the visit
    select to_jsonb(i) into payer from public.invoices i where i.hospital_id = m.hospital_id and i.patient_id = m.patient_id and m.visit_id is not null and i.visit_id = m.visit_id
       and coalesce(i.status, '') <> 'Cancelled' and coalesce(i.payment_method, '') !~* '^(cash|m-?pesa|card|split|self|$)' order by i.created_at desc limit 1;
    select full_name into v_patient from public.patients where id = m.patient_id;
    execute format('insert into public.invoices(hospital_id, patient_id, visit_id, patient_name, invoice_no, services, amount_kes, paid_kes, balance_kes, status, payment_method, insurer, notes)
      values ($1, $2, $3, $4, $5, $6::%s, $7, 0, $7, ''Pending'', $8, $9, $10) returning id', v_type) into v_id
      using m.hospital_id, m.patient_id, m.visit_id, v_patient, 'INV-' || upper(substr(md5(gen_random_uuid()::text), 1, 8)), jsonb_build_array(line)::text, total,
            coalesce(payer->>'payment_method', 'Cash'), payer->>'insurer', v_note;
  end if;
  update public.ward_stock_moves set unit_price = price, amount = total, billing = 'billed', invoice_id = v_id where id = m.id;
  perform set_config('app.ward_flow', 'off', true);
end $$;

create or replace function public.stock_open_visit(p_hospital uuid, p_patient uuid, p_visit uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  if p_patient is null or to_regclass('public.visits') is null then return null; end if;
  if p_visit is not null then
    execute 'select id from public.visits where id = $1 and hospital_id = $2 and patient_id = $3' into v using p_visit, p_hospital, p_patient;
    if v is null then raise exception 'That visit belongs to another patient'; end if;
    return v;
  end if;
  execute 'select id from public.visits where hospital_id = $1 and patient_id = $2 and coalesce(status::text, '''') !~* ''(complete|discharg|cancel)'' order by created_at desc limit 1'
    into v using p_hospital, p_patient;
  return v;
end $$;

create or replace function public.stock_move_json(p_move bigint)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('move_id', m.id, 'balance', m.balance_after, 'billing', m.billing, 'amount', m.amount, 'order_status', m.order_status,
    'invoice_no', (select i.invoice_no from public.invoices i where i.id = m.invoice_id)) from public.ward_stock_moves m where m.id = p_move
$$;

create or replace function public.dept_give(p_stock uuid, p_qty numeric, p_patient uuid default null, p_visit uuid default null, p_patient_label text default null,
  p_ordered_by text default null, p_note text default null, p_prescription text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ws public.ward_stock; v_id bigint; v_controlled boolean; v_doctor boolean;
begin
  select * into ws from public.ward_stock where id = p_stock;
  if ws.id is null or not public.stock_can_access(ws.hospital_id) then raise exception 'Stock item not found'; end if;
  if p_patient is null and coalesce(trim(p_patient_label), '') = '' then raise exception 'Choose the patient, or describe the unknown patient'; end if;
  if p_patient is not null and not exists (select 1 from public.patients where id = p_patient and hospital_id = ws.hospital_id) then raise exception 'Patient not found'; end if;
  select i.controlled_drug into v_controlled from public.pharmacy_inventory i where i.id = ws.inventory_id;
  v_doctor := public.stock_prescriber(ws.hospital_id);
  if v_controlled and p_patient is null then raise exception '% is a controlled medicine: register the patient first, a temporary name is enough', ws.drug_name; end if;
  if v_controlled and coalesce(trim(p_ordered_by), '') = '' and not v_doctor then raise exception '% is a controlled medicine: write who ordered it', ws.drug_name; end if;
  perform set_config('app.ward_flow', 'on', true);
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, patient_id, visit_id, patient_label, ordered_by, order_status, reason, prescription_id, performed_by_name)
  values (ws.hospital_id, ws.id, 'use', p_qty, p_patient, public.stock_open_visit(ws.hospital_id, p_patient, p_visit), case when p_patient is null then trim(p_patient_label) end,
    nullif(trim(p_ordered_by), ''), case when coalesce(trim(p_ordered_by), '') <> '' and not v_doctor and nullif(p_prescription, '') is null then 'pending' end,
    nullif(trim(p_note), ''), nullif(p_prescription, ''), nullif(trim(p_name), '')) returning id into v_id;
  perform set_config('app.ward_flow', 'off', true);
  perform public.stock_cd(ws.hospital_id, ws.inventory_id, ws.ward, 'administered', p_qty, p_patient, coalesce(nullif(trim(p_ordered_by), ''), nullif(trim(p_name), '')), null, p_note, nullif(trim(p_name), ''));
  perform public.stock_bill(v_id);
  return public.stock_move_json(v_id);
end $$;

-- An unknown patient was identified: the medicine joins their record and their bill
create or replace function public.dept_link_patient(p_move bigint, p_patient uuid, p_visit uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.ward_stock_moves;
begin
  select * into m from public.ward_stock_moves where id = p_move for update;
  if m.id is null or not public.stock_can_access(m.hospital_id) then raise exception 'Entry not found'; end if;
  if m.kind <> 'use' or m.patient_id is not null or m.reversed_by is not null then raise exception 'This entry already has its patient'; end if;
  if not exists (select 1 from public.patients where id = p_patient and hospital_id = m.hospital_id) then raise exception 'Patient not found'; end if;
  perform set_config('app.ward_flow', 'on', true);
  update public.ward_stock_moves set patient_id = p_patient, visit_id = public.stock_open_visit(m.hospital_id, p_patient, p_visit) where id = m.id;
  perform set_config('app.ward_flow', 'off', true);
  perform public.stock_bill(m.id);
  return public.stock_move_json(m.id);
end $$;

-- The doctor signs an order that was given by word of mouth
create or replace function public.dept_sign_order(p_move bigint, p_name text default null)
returns void language plpgsql security definer set search_path = public as $$
declare m public.ward_stock_moves;
begin
  select * into m from public.ward_stock_moves where id = p_move for update;
  if m.id is null or not public.stock_prescriber(m.hospital_id) then raise exception 'Only a doctor can sign the order'; end if;
  if m.order_status is distinct from 'pending' then raise exception 'This order does not need a signature'; end if;
  perform set_config('app.ward_flow', 'on', true);
  update public.ward_stock_moves set order_status = 'signed', signed_by = auth.uid(), signed_by_name = nullif(trim(p_name), ''), signed_at = now() where id = m.id;
  perform set_config('app.ward_flow', 'off', true);
end $$;

-- Recorded by mistake: stock goes back and the unpaid charge comes off
create or replace function public.dept_undo_give(p_move bigint, p_reason text, p_name text default null)
returns void language plpgsql security definer set search_path = public as $$
declare m public.ward_stock_moves; ws public.ward_stock; bill record; v_lines jsonb; v_back bigint; v_type text; v_controlled boolean;
begin
  select * into m from public.ward_stock_moves where id = p_move for update;
  if m.id is null or not public.stock_can_access(m.hospital_id) then raise exception 'Entry not found'; end if;
  if m.kind <> 'use' or m.reversed_by is not null then raise exception 'Only a medicine given to a patient can be undone, once'; end if;
  if m.performed_by is distinct from auth.uid() and not public.pharm_is_staff(m.hospital_id) then raise exception 'Only the person who recorded it or the pharmacy can undo it'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Give the reason'; end if;
  select * into ws from public.ward_stock where id = m.ward_stock_id;
  select i.controlled_drug into v_controlled from public.pharmacy_inventory i where i.id = ws.inventory_id;
  if v_controlled and not public.pharm_is_staff(m.hospital_id) then raise exception '% is a controlled medicine: the pharmacist must correct it', ws.drug_name; end if;
  if m.invoice_id is not null then
    select i.id, i.status, coalesce(i.paid_kes, 0) as paid, i.invoice_no, coalesce(nullif(i.services::text, ''), '[]')::jsonb as lines into bill from public.invoices i where i.id = m.invoice_id for update;
    if bill.id is not null and bill.status <> 'Cancelled' then
      if bill.status <> 'Pending' or bill.paid > 0 then raise exception 'Bill % already has a payment: ask the cashier for a refund first', bill.invoice_no; end if;
      select format_type(a.atttypid, null) into v_type from pg_attribute a where a.attrelid = 'public.invoices'::regclass and a.attname = 'services';
      select coalesce(jsonb_agg(x), '[]') into v_lines from jsonb_array_elements(bill.lines) x where x->>'source_id' is distinct from 'GIVEN-' || m.id;
      execute format('update public.invoices set services = $1::%s, amount_kes = greatest(amount_kes - $2, 0), balance_kes = greatest(amount_kes - $2, 0), status = $3 where id = $4', v_type)
        using v_lines::text, m.amount, case when jsonb_array_length(v_lines) = 0 then 'Cancelled' else 'Pending' end, bill.id;
    end if;
  end if;
  perform set_config('app.ward_flow', 'on', true);
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, batches, patient_id, reason, reverses, performed_by_name)
  values (m.hospital_id, m.ward_stock_id, 'reverse', m.quantity, m.batches, m.patient_id, trim(p_reason), m.id, nullif(trim(p_name), '')) returning id into v_back;
  update public.ward_stock_moves set reversed_by = v_back, billing = 'undone', order_status = null where id = m.id;
  perform set_config('app.ward_flow', 'off', true);
  perform public.stock_cd(m.hospital_id, ws.inventory_id, ws.ward, 'adjustment', m.quantity, m.patient_id, null, null, 'Undone: ' || trim(p_reason), p_name);
end $$;

create or replace function public.dept_remove(p_stock uuid, p_kind text, p_qty numeric, p_reason text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ws public.ward_stock; v_id bigint;
begin
  select * into ws from public.ward_stock where id = p_stock;
  if ws.id is null or not public.stock_can_access(ws.hospital_id) then raise exception 'Stock item not found'; end if;
  if p_kind not in ('expired', 'wasted') then raise exception 'Choose expired or wasted'; end if;
  if p_kind = 'wasted' and coalesce(trim(p_reason), '') = '' then raise exception 'Say what happened'; end if;
  perform set_config('app.ward_flow', 'on', true);
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, reason, performed_by_name)
  values (ws.hospital_id, ws.id, p_kind, p_qty, nullif(trim(p_reason), ''), nullif(trim(p_name), '')) returning id into v_id;
  perform set_config('app.ward_flow', 'off', true);
  perform public.stock_cd(ws.hospital_id, ws.inventory_id, ws.ward, 'destruction', p_qty, null, null, null, coalesce(nullif(trim(p_reason), ''), 'Expired'), nullif(trim(p_name), ''));
  return public.stock_move_json(v_id);
end $$;

create or replace function public.dept_count(p_stock uuid, p_counted numeric, p_reason text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare ws public.ward_stock; m public.ward_stock_moves;
begin
  select * into ws from public.ward_stock where id = p_stock;
  if ws.id is null or not public.stock_can_access(ws.hospital_id) then raise exception 'Stock item not found'; end if;
  perform set_config('app.ward_flow', 'on', true);
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, reason, performed_by_name)
  values (ws.hospital_id, ws.id, 'count', p_counted, nullif(trim(p_reason), ''), nullif(trim(p_name), '')) returning * into m;
  perform set_config('app.ward_flow', 'off', true);
  if exists (select 1 from public.pharmacy_inventory i where i.id = ws.inventory_id and i.controlled_drug) then
    perform public.stock_cd(ws.hospital_id, ws.inventory_id, ws.ward, 'balance_check', p_counted, null, null, null, coalesce(nullif(trim(p_reason), ''), 'Count'), nullif(trim(p_name), ''));
  elsif m.variance < 0 then
    perform public.stock_notify(ws.hospital_id, 'Stock missing: ' || ws.ward, ws.drug_name || ': ' || abs(m.variance) || ' missing at count. ' || p_reason, jsonb_build_object('ward_stock_id', ws.id));
  end if;
  return jsonb_build_object('variance', m.variance, 'balance', m.balance_after);
end $$;

-- A satellite pharmacy releases a prescription from its own shelf; the bill is the pharmacy's own receipt
create or replace function public.dept_dispense(p_hospital uuid, p_location text, p_inventory uuid, p_qty numeric, p_reference text default null, p_prescription text default null,
  p_patient uuid default null, p_visit uuid default null, p_prescriber text default null, p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_place text; m public.ward_stock_moves; price numeric;
begin
  if not public.pharm_is_staff(p_hospital) then raise exception 'Only pharmacy staff can dispense'; end if;
  v_place := public.stock_place(p_hospital, p_location);
  if not public.stock_is_satellite(p_hospital, v_place) then raise exception '% is not a pharmacy', v_place; end if;
  select coalesce((to_jsonb(i)->>'selling_price')::numeric, 0) into price from public.pharmacy_inventory i where i.id = p_inventory;
  perform set_config('app.ward_flow', 'on', true);
  insert into public.ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, reference, prescription_id, patient_id, visit_id, ordered_by, performed_by_name, unit_price, amount, billing)
  values (p_hospital, public.stock_row(p_hospital, v_place, p_inventory), 'dispense', p_qty, p_reference, p_prescription, p_patient, p_visit, p_prescriber, nullif(trim(p_name), ''), price, round(price * p_qty, 2), 'pharmacy_bill')
  returning * into m;
  perform set_config('app.ward_flow', 'off', true);
  perform public.stock_cd(p_hospital, p_inventory, v_place, 'administered', p_qty, p_patient, coalesce(p_prescriber, 'See prescription'), null, p_reference, nullif(trim(p_name), ''));
  return jsonb_build_object('batches', m.batches, 'balance', m.balance_after);
end $$;

-- ---------------------------------------------------------------- drug flow: opening + in - out = expected, against the counts
create or replace function public.stock_flow(p_hospital uuid, p_from timestamptz, p_to timestamptz)
returns table(location text, kind text, inventory_id uuid, drug_name text, opening numeric, received numeric, given numeric, dispensed numeric, sent_out numeric,
  expired numeric, wasted numeric, count_difference numeric, closing numeric, lost_on_way numeric, given_value numeric, unbilled_value numeric, unit_price numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not (public.stock_can_access(p_hospital) or coalesce(public.pay_access_level(p_hospital, auth.uid()), '') = 'manage') then raise exception 'You do not have access to the drug flow'; end if;
  return query
  with mv as (
    select m.*, case when m.kind = 'count' then m.variance when m.kind in ('topup', 'recalled', 'reverse') then m.quantity else -m.quantity end as d
      from public.ward_stock_moves m where m.hospital_id = p_hospital and m.created_at >= p_from
  ), agg as (
    select mv.ward_stock_id,
      sum(mv.d) as since_from, coalesce(sum(mv.d) filter (where mv.created_at >= p_to), 0) as since_to,
      coalesce(sum(mv.quantity) filter (where mv.kind = 'topup' and mv.created_at < p_to), 0) as got,
      coalesce(sum(case mv.kind when 'use' then mv.quantity when 'reverse' then -mv.quantity end) filter (where mv.created_at < p_to), 0) as used,
      coalesce(sum(mv.quantity) filter (where mv.kind = 'dispense' and mv.created_at < p_to), 0) as disp,
      coalesce(sum(case when mv.kind in ('return', 'transfer_out') then mv.quantity when mv.kind = 'recalled' then -mv.quantity end) filter (where mv.created_at < p_to), 0) as outgo,
      coalesce(sum(mv.quantity) filter (where mv.kind = 'expired' and mv.created_at < p_to), 0) as exp,
      coalesce(sum(mv.quantity) filter (where mv.kind = 'wasted' and mv.created_at < p_to), 0) as waste,
      coalesce(sum(mv.variance) filter (where mv.kind = 'count' and mv.created_at < p_to), 0) as diff,
      coalesce(sum(mv.amount) filter (where mv.kind = 'use' and mv.reversed_by is null and mv.created_at < p_to), 0) as val,
      coalesce(sum(mv.amount) filter (where mv.kind = 'use' and mv.reversed_by is null and mv.billing = 'no_patient' and mv.created_at < p_to), 0) as unbilled
      from mv group by mv.ward_stock_id
  ), lost as (
    select r.ward as place, (l->>'inventory_id')::uuid as inv, sum((l->>'issued')::numeric - (l->>'received')::numeric) as q
      from public.ward_topup_requests r, jsonb_array_elements(r.lines) l
     where r.hospital_id = p_hospital and r.shortage and r.received_at >= p_from and r.received_at < p_to group by 1, 2
  )
  select ws.ward, coalesce((select sl.kind from public.stock_locations sl where sl.hospital_id = p_hospital and lower(sl.name) = lower(ws.ward)), 'department'), ws.inventory_id, ws.drug_name,
    ws.quantity - coalesce(a.since_from, 0), coalesce(a.got, 0), coalesce(a.used, 0), coalesce(a.disp, 0), coalesce(a.outgo, 0), coalesce(a.exp, 0), coalesce(a.waste, 0),
    coalesce(a.diff, 0), ws.quantity - coalesce(a.since_to, 0), coalesce(lost.q, 0), coalesce(a.val, 0), coalesce(a.unbilled, 0), coalesce((to_jsonb(i)->>'selling_price')::numeric, 0)
    from public.ward_stock ws left join agg a on a.ward_stock_id = ws.id left join lost on lost.place = ws.ward and lost.inv = ws.inventory_id left join public.pharmacy_inventory i on i.id = ws.inventory_id
   where ws.hospital_id = p_hospital and (ws.quantity <> 0 or a.ward_stock_id is not null or lost.q is not null)
  union all
  -- the main pharmacy, from its own stock log
  select 'Main pharmacy'::text, 'main'::text, i.id, i.drug_name, i.quantity_in_stock::numeric - s.since_from, s.got, 0::numeric, s.went - s.sent, s.sent, 0::numeric, 0::numeric, 0::numeric,
    i.quantity_in_stock::numeric - s.since_to, coalesce(lost.q, 0), 0::numeric, 0::numeric, coalesce((to_jsonb(i)->>'selling_price')::numeric, 0)
    from public.pharmacy_inventory i
    join (select x.inventory_id as inv, sum(x.quantity_delta) as since_from, coalesce(sum(x.quantity_delta) filter (where x.created_at >= p_to), 0) as since_to,
            coalesce(sum(x.quantity_delta) filter (where x.quantity_delta > 0 and x.created_at < p_to), 0) as got,
            coalesce(-sum(x.quantity_delta) filter (where x.quantity_delta < 0 and x.created_at < p_to), 0) as went,
            coalesce(-sum(x.quantity_delta) filter (where x.movement_type = 'Transfer out' and x.created_at < p_to), 0) as sent
            from public.pharmacy_stock_movements x where x.hospital_id = p_hospital and x.created_at >= p_from group by x.inventory_id) s on s.inv = i.id
    left join lost on lost.place = 'Main pharmacy' and lost.inv = i.id
   where i.hospital_id = p_hospital
  order by 1, 4;
end $$;

-- The main pharmacy's stock log says where the stock went
do $$ begin
  if exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid where g.tgrelid = 'public.pharmacy_inventory'::regclass
              and g.tgname = 'pharmacy_inventory_stock_movement' and p.prosecdef) then
    execute $f$
      create or replace function public.record_pharmacy_inventory_movement()
      returns trigger language plpgsql security definer set search_path = public as $b$
      declare v_before numeric := 0; v_after numeric := coalesce(new.quantity_in_stock, 0); v_reason text := nullif(current_setting('app.stock_reason', true), '');
      begin
        if tg_op = 'UPDATE' then v_before := coalesce(old.quantity_in_stock, 0); end if;
        if v_after = v_before then return null; end if;
        insert into public.pharmacy_stock_movements (hospital_id, inventory_id, movement_type, quantity_delta, quantity_before, quantity_after, reference_type, reason, performed_by)
        values (new.hospital_id, new.id, case when v_reason is not null then case when v_after < v_before then 'Transfer out' else 'Return' end when v_after < v_before then 'Dispense' else 'Receipt' end,
          v_after - v_before, v_before, v_after, 'pharmacy_inventory',
          coalesce(v_reason, case when tg_op = 'INSERT' then 'Opening stock or new catalogue item' else 'Inventory quantity changed' end), auth.uid()::text);
        return null;
      end $b$ $f$;
  end if;
end $$;

-- ---------------------------------------------------------------- access
create or replace function public.stock_locations_before()
returns trigger language plpgsql as $$
begin
  new.name := trim(new.name);
  if lower(new.name) in ('pharmacy', 'main pharmacy', 'main store') then raise exception 'The main pharmacy is already there'; end if;
  if tg_op = 'UPDATE' and (new.name, new.hospital_id) is distinct from (old.name, old.hospital_id) then raise exception 'A location keeps its name: its records use it. Close it and add a new one'; end if;
  return new;
end $$;
drop trigger if exists trg_stock_locations_before on public.stock_locations;
create trigger trg_stock_locations_before before insert or update on public.stock_locations for each row execute function public.stock_locations_before();

alter table public.stock_locations enable row level security;
alter table public.ward_stock_batches enable row level security;
drop policy if exists stock_locations_read on public.stock_locations;
drop policy if exists stock_locations_add on public.stock_locations;
drop policy if exists stock_locations_change on public.stock_locations;
drop policy if exists ward_stock_batches_read on public.ward_stock_batches;
create policy stock_locations_read on public.stock_locations for select to authenticated using (public.stock_can_access(hospital_id) or public.pharm_is_staff(hospital_id));   -- see 20270106000000_stock_read_access.sql
create policy stock_locations_add on public.stock_locations for insert to authenticated with check (public.pharm_is_staff(hospital_id));
create policy stock_locations_change on public.stock_locations for update to authenticated using (public.pharm_is_staff(hospital_id)) with check (public.pharm_is_staff(hospital_id));
create policy ward_stock_batches_read on public.ward_stock_batches for select to authenticated using (public.stock_can_access(hospital_id));
drop policy if exists cd_register_read on public.cd_register;
drop policy if exists cd_register_insert on public.cd_register;
create policy cd_register_read on public.cd_register for select to authenticated using (public.stock_can_access(hospital_id));
create policy cd_register_insert on public.cd_register for insert to authenticated with check (public.stock_can_access(hospital_id) and (lower(location) <> 'pharmacy' or public.pharm_is_staff(hospital_id)));
do $$ begin   -- the same people read the balances and witness
  execute replace(pg_get_functiondef('public.cd_balances(uuid)'::regprocedure), 'clin_can_access', 'stock_can_access');
  execute replace(pg_get_functiondef('public.cd_witness(uuid, text)'::regprocedure), 'clin_can_access', 'stock_can_access');
end $$;
drop policy if exists ward_stock_read on public.ward_stock;
drop policy if exists ward_stock_moves_clinical on public.ward_stock_moves;
drop policy if exists ward_topup_clinical on public.ward_topup_requests;
create policy ward_stock_read on public.ward_stock for select to authenticated using (public.stock_can_access(hospital_id));
create policy ward_stock_moves_clinical on public.ward_stock_moves for all to authenticated using (public.stock_can_access(hospital_id)) with check (public.stock_can_access(hospital_id));
create policy ward_topup_clinical on public.ward_topup_requests for select to authenticated using (public.stock_can_access(hospital_id));
revoke all on public.stock_locations, public.ward_stock_batches from anon, authenticated;
grant select, insert, update on public.stock_locations to authenticated;
grant select on public.ward_stock_batches to authenticated;
grant all on public.stock_locations, public.ward_stock_batches to service_role;
revoke insert on public.ward_topup_requests from authenticated;   -- only through the functions

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('stock_prescriber', 'stock_place', 'stock_is_satellite', 'stock_row', 'stock_notify', 'stock_cd', 'stock_cd_transfer', 'stock_take', 'stock_put', 'stock_split', 'stock_may_issue', 'stock_lines',
     'stock_issue_apply', 'stock_bill', 'cd_register_order', 'stock_open_visit', 'stock_move_json', 'ward_stock_before', 'ward_stock_moves_before', 'ward_stock_moves_immutable') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('stock_can_access', 'stock_request_create', 'stock_request_issue', 'stock_send', 'stock_receive', 'stock_cancel', 'dept_give', 'dept_link_patient', 'dept_sign_order', 'dept_undo_give', 'dept_remove', 'dept_count',
     'dept_dispense', 'stock_flow', 'ward_topup_create', 'ward_topup_issue', 'ward_topup_receive') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  if to_regprocedure('public.audit_row_change()') is not null then
    drop trigger if exists trg_audit_change on public.stock_locations;
    create trigger trg_audit_change after insert or update or delete on public.stock_locations for each row execute function public.audit_row_change();
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- self-test: works through everything as a real admin, lists every problem, then undoes it all
do $$
declare u record; inv uuid; pat uuid; req uuid; ws uuid; g jsonb; bill uuid; w text; step text; steps int := 0; bad text := ''; msg text;
        T constant text := 'ZZ SELF TEST'; P constant text := 'ZZ SELF TEST PHARMACY';
begin
  select user_id, hospital_id into u from public.hospital_users
   where active is distinct from false and lower(role::text) = 'admin' order by is_primary desc nulls last limit 1;
  if u.user_id is null then
    perform set_config('remedacare.dept_stock_check', 'OK - installed (no admin user to test with)', false);
    return;
  end if;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', u.user_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', u.user_id::text, true);
    select p1.id into pat from public.patients p1 where p1.hospital_id = u.hospital_id limit 1;
    select i.id into inv from public.pharmacy_inventory i where i.hospital_id = u.hospital_id and i.quantity_in_stock >= 12 and i.selling_price > 0 and not i.controlled_drug
       and not exists (select 1 from public.drug_batches b where b.hospital_id = i.hospital_id and lower(b.drug_name) = lower(i.drug_name)) limit 1;
    set local role authenticated;
    foreach step in array array['bill', 'statuses', 'payment', 'places', 'send', 'receive', 'request', 'give', 'bill grows', 'undo', 'unknown patient', 'count', 'waste', 'return', 'other pharmacy', 'controlled', 'flow'] loop
      continue when (inv is null and step not in ('bill', 'statuses', 'payment', 'places', 'flow')) or (pat is null and step in ('bill', 'statuses', 'payment', 'give', 'bill grows', 'undo', 'unknown patient', 'controlled'));
      steps := steps + 1;
      begin
        case step
        when 'bill' then
          insert into public.invoices(hospital_id, patient_id, patient_name, invoice_no, services, amount_kes, paid_kes, balance_kes, status, payment_method)
          values (u.hospital_id, pat, T, 'ZZ-SELF-TEST', '[]', 100, 0, 100, 'Pending', 'Cash') returning id into bill;
        when 'statuses' then
          foreach w in array array['Partial', 'Approved', 'Cancelled', 'Pending'] loop update public.invoices set status = w where id = bill; end loop;
          foreach w in array array['M-Pesa', 'SHA', 'Split', 'Credit', 'Jubilee', 'Cash'] loop update public.invoices set payment_method = w where id = bill; end loop;
        when 'payment' then
          update public.invoices set paid_kes = 100 where id = bill;
          if (select balance_kes from public.invoices where id = bill) is distinct from 0 then raise exception 'the balance did not go to zero'; end if;
        when 'places' then
          insert into public.stock_locations(hospital_id, name, kind) values (u.hospital_id, T, 'department'), (u.hospital_id, P, 'satellite');
        when 'send' then
          req := public.stock_send(u.hospital_id, 'Main pharmacy', T, jsonb_build_array(jsonb_build_object('inventory_id', inv, 'quantity', 6)));
        when 'receive' then
          perform public.stock_receive(req);
          select id into ws from public.ward_stock where hospital_id = u.hospital_id and ward = T;
        when 'request' then
          perform public.stock_cancel(public.stock_request_create(u.hospital_id, T, jsonb_build_array(jsonb_build_object('inventory_id', inv, 'quantity', 1)), 'emergency'), 'test');
        when 'give' then
          g := public.dept_give(ws, 1, pat);
          if g->>'invoice_no' is null then raise exception 'the medicine was given but not billed'; end if;
        when 'bill grows' then
          if public.dept_give(ws, 1, pat)->>'invoice_no' is distinct from g->>'invoice_no' then raise exception 'a second bill was started'; end if;
        when 'undo' then
          perform public.dept_undo_give((g->>'move_id')::bigint, 'test');
        when 'unknown patient' then
          g := public.dept_give(ws, 1, null, null, 'Test');
          perform public.dept_link_patient((g->>'move_id')::bigint, pat);
        when 'count' then
          perform public.dept_count(ws, 5, 'test');
        when 'waste' then
          perform public.dept_remove(ws, 'wasted', 1, 'test');
        when 'return' then
          perform public.stock_receive(public.stock_send(u.hospital_id, T, 'Main pharmacy', jsonb_build_array(jsonb_build_object('inventory_id', inv, 'quantity', 1)), 'test'));
        when 'other pharmacy' then
          perform public.stock_receive(public.stock_send(u.hospital_id, T, P, jsonb_build_array(jsonb_build_object('inventory_id', inv, 'quantity', 1))));
          perform public.dept_dispense(u.hospital_id, P, inv, 1, 'test', null, pat);
        when 'controlled' then
          reset role;
          update public.pharmacy_inventory set controlled_drug = true where id = inv;
          set local role authenticated;
          insert into public.cd_register(hospital_id, inventory_id, entry_type, quantity) values (u.hospital_id, inv, 'receipt', 5);
          perform public.stock_receive(public.stock_send(u.hospital_id, 'Main pharmacy', T, jsonb_build_array(jsonb_build_object('inventory_id', inv, 'quantity', 1))));
          perform public.dept_give(ws, 1, pat, null, null, 'Test');
        when 'flow' then
          perform count(*) from public.stock_flow(u.hospital_id, now() - interval '1 day', now() + interval '1 minute');
        end case;
      exception when others then
        bad := bad || ' [' || step || '] ' || sqlerrm || '.';
      end;
    end loop;
    raise exception using errcode = 'P0777', message = 'undo';
  exception
    when sqlstate 'P0777' then null;
    when others then bad := bad || ' [setup] ' || sqlerrm || '.';
  end;
  msg := case when bad <> '' then 'PROBLEM:' || bad else 'OK - department stock and bills are ready (' || steps || ' checks' || case when inv is null then '; add a drug with 12 or more in stock to test the rest' else '' end || ')' end;
  perform set_config('remedacare.dept_stock_check', msg, false);
end $$;
select current_setting('remedacare.dept_stock_check') as result;
