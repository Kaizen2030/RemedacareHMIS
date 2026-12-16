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
