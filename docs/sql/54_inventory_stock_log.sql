-- =============================================================================
-- RemedacareHMS - FIX DRUG INVENTORY: adding drugs, importing and changing stock
-- Generated from supabase/migrations/20270102000000_inventory_stock_log.sql - do not edit by hand.
-- Paste the whole file into SQL Editor, Run. The result must say OK.
-- One transaction: if anything fails, nothing changes. Safe to run again.
-- =============================================================================

begin;

do $$ begin
  if to_regclass('public.pharmacy_inventory') is null or to_regclass('public.pharmacy_stock_movements') is null then
    raise exception 'This is not the RemedacareHMS database, or pharmacy stock is not installed. Nothing was changed.';
  end if;
end $$;
-- Inventory: every stock change writes a line in pharmacy_stock_movements, but members may only read that table, so
-- adding a drug or changing stock from the app was refused. The log is now written by the database itself, after the
-- drug is saved. Also adds the pack and photo columns that some databases never received.

alter table public.pharmacy_inventory
  add column if not exists stock_wholes integer not null default 0,
  add column if not exists stock_pieces numeric(14,3) not null default 0,
  add column if not exists pack_size integer not null default 1,
  add column if not exists price_kes numeric(14,2),
  add column if not exists piece_price_kes numeric(14,2),
  add column if not exists cost_price_kes numeric(14,2),
  add column if not exists image_url text,
  add column if not exists image_source text,
  add column if not exists updated_at timestamptz not null default now();

-- Remove every trigger that uses the old function, whatever it was called.
do $$
declare t record;
begin
  for t in select g.tgname from pg_trigger g join pg_proc p on p.oid = g.tgfoid
            where g.tgrelid = 'public.pharmacy_inventory'::regclass and not g.tgisinternal
              and p.proname in ('record_pharmacy_inventory_movement', 'pharmacy_inventory_pack_stock') loop
    execute format('drop trigger %I on public.pharmacy_inventory', t.tgname);
  end loop;
end $$;

-- Keeps whole packs and loose pieces in step when only the total changed.
create or replace function public.pharmacy_inventory_pack_stock()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.quantity_in_stock is distinct from old.quantity_in_stock or new.pack_size is distinct from old.pack_size)
     and new.stock_wholes is not distinct from old.stock_wholes
     and new.stock_pieces is not distinct from old.stock_pieces then
    new.stock_wholes := floor(greatest(coalesce(new.quantity_in_stock, 0), 0) / greatest(coalesce(new.pack_size, 1), 1));
    new.stock_pieces := mod(greatest(coalesce(new.quantity_in_stock, 0), 0)::numeric, greatest(coalesce(new.pack_size, 1), 1)::numeric);
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Runs with the owner rights, so staff still cannot write or change the log themselves.
create or replace function public.record_pharmacy_inventory_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_before numeric := 0; v_after numeric := coalesce(new.quantity_in_stock, 0);
begin
  if tg_op = 'UPDATE' then v_before := coalesce(old.quantity_in_stock, 0); end if;
  if v_after = v_before then return null; end if;
  insert into public.pharmacy_stock_movements (hospital_id, inventory_id, movement_type, quantity_delta, quantity_before, quantity_after,
    reference_type, reason, performed_by)
  values (new.hospital_id, new.id, case when v_after < v_before then 'Dispense' else 'Receipt' end, v_after - v_before, v_before, v_after,
    'pharmacy_inventory', case when tg_op = 'INSERT' then 'Opening stock or new catalogue item' else 'Inventory quantity changed' end, auth.uid()::text);
  return null;
end $$;
revoke all on function public.record_pharmacy_inventory_movement(), public.pharmacy_inventory_pack_stock() from public;

create trigger pharmacy_inventory_pack_stock before update on public.pharmacy_inventory
  for each row execute function public.pharmacy_inventory_pack_stock();
create trigger pharmacy_inventory_stock_movement after insert or update on public.pharmacy_inventory
  for each row execute function public.record_pharmacy_inventory_movement();

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- self-test: adds and changes a drug as a real admin, then undoes it
do $$
declare u record; msg text;
begin
  select user_id, hospital_id into u from public.hospital_users
   where active is distinct from false and lower(role::text) = 'admin' order by is_primary desc nulls last limit 1;
  if u.user_id is null then
    msg := 'No admin user found to test with';
  else
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', u.user_id, 'role', 'authenticated')::text, true);
      perform set_config('request.jwt.claim.sub', u.user_id::text, true);
      set local role authenticated;
      insert into public.pharmacy_inventory (hospital_id, drug_name, generic_name, category, dosage_form, strength, pack_size, price_kes, piece_price_kes,
        selling_price, cost_price_kes, unit_cost, quantity_in_stock, stock_wholes, stock_pieces, reorder_level, minimum_stock_level, supplier, location,
        controlled_drug, requires_cold_chain, active, is_active)
      values (u.hospital_id, 'ZZ SELF TEST 5 mg', 'Test', 'Endocrine', 'Injection', '5 mg', 30, 113.5, 3.78, 3.78, 85, 2.83, 300, 10, 0, 30, 30,
        'Test', 'Fridge 1', false, true, true, true);
      update public.pharmacy_inventory set quantity_in_stock = 305 where hospital_id = u.hospital_id and drug_name = 'ZZ SELF TEST 5 mg' and stock_wholes = 10;
      if not found then raise exception 'the drug was saved but could not be changed'; end if;
      raise exception using errcode = 'P0777', message = 'undo';
    exception
      when sqlstate 'P0777' then msg := 'OK - you can import your drugs now';
      when others then msg := 'PROBLEM: ' || sqlerrm;
    end;
  end if;
  perform set_config('remedacare.inventory_check', msg, false);
end $$;
select current_setting('remedacare.inventory_check') as result;
