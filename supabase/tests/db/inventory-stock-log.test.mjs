// docs/sql/54 on a database like the live one: no pack columns, a stock log members may only read, and the old trigger.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const root = new URL('../../../', import.meta.url)
const old = readFileSync(new URL('supabase/migrations/20261003000400_upgrade_hmis_pharmacy_inventory.sql', root), 'utf8')
const fix = readFileSync(new URL('docs/sql/54_inventory_stock_log.sql', root), 'utf8')
const H = '11111111-1111-4111-8111-111111111111'
const U = 'aaaaaaaa-0000-4000-8000-000000000001'

async function live({ inventoryPolicy = true } = {}) {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $$;
    grant usage on schema auth, public to authenticated;
    create table hospital_users (user_id uuid, hospital_id uuid, role text, active boolean, is_primary boolean);
    insert into hospital_users values ('${U}', '${H}', 'admin', true, true);
    create table pharmacy_inventory (id uuid primary key default gen_random_uuid(), hospital_id uuid, drug_name text, generic_name text, category text, dosage_form text,
      strength text, quantity_in_stock integer default 0, reorder_level integer, minimum_stock_level numeric, selling_price numeric, unit_cost numeric, supplier text, location text,
      controlled_drug boolean, requires_cold_chain boolean, active boolean, is_active boolean, updated_at timestamptz);
    create table pharmacy_stock_movements (id uuid primary key default gen_random_uuid(), hospital_id uuid not null, inventory_id uuid not null references pharmacy_inventory(id),
      movement_type text not null, quantity_delta numeric not null check (quantity_delta <> 0), quantity_before numeric, quantity_after numeric, reference_type text, reason text, performed_by text);
    alter table hospital_users enable row level security; alter table pharmacy_inventory enable row level security; alter table pharmacy_stock_movements enable row level security;
    create policy a on hospital_users for select to authenticated using (user_id = auth.uid());
    create policy b on pharmacy_stock_movements for select to authenticated using (true);
    ${inventoryPolicy ? 'create policy c on pharmacy_inventory for all to authenticated using (true) with check (true);' : ''}
    grant select, insert, update, delete on all tables in schema public to authenticated;`)
  await db.exec(old.slice(old.indexOf('create or replace function public.record_pharmacy'), old.indexOf('alter table public.pharmacy_storage_locations enable')))
  return db
}
const asAdmin = (db, sql) => db.exec(`select set_config('request.jwt.claims', '{"sub":"${U}"}', false); set role authenticated; ${sql}`).finally(() => db.exec('reset role'))
const ADD = `insert into pharmacy_inventory (hospital_id, drug_name, quantity_in_stock) values ('${H}', 'Amaryl 4 mg', 300)`

test('adding a drug with stock is refused before the fix and logged after it', async () => {
  const db = await live()
  await assert.rejects(asAdmin(db, ADD), /row-level security policy for table "pharmacy_stock_movements"/)
  for (let i = 0; i < 2; i += 1) { // safe to run twice
    const out = await db.exec(fix)
    assert.match(out.at(-1).rows[0].result, /^OK/)
  }
  assert.equal((await db.query('select * from pharmacy_inventory')).rows.length, 0, 'the self-test leaves nothing behind')
  await asAdmin(db, ADD)
  await asAdmin(db, `update pharmacy_inventory set quantity_in_stock = 280, pack_size = 30`)
  const { rows } = await db.query('select movement_type, quantity_delta::int d, performed_by from pharmacy_stock_movements order by quantity_delta desc')
  assert.deepEqual(rows, [{ movement_type: 'Receipt', d: 300, performed_by: U }, { movement_type: 'Dispense', d: -20, performed_by: U }])
  const s = (await db.query('select stock_wholes, stock_pieces::int p from pharmacy_inventory')).rows[0]
  assert.deepEqual(s, { stock_wholes: 9, p: 10 })
  await assert.rejects(asAdmin(db, `insert into pharmacy_stock_movements (hospital_id, inventory_id, movement_type, quantity_delta) select '${H}', id, 'Receipt', 5 from pharmacy_inventory`), /row-level security/, 'staff still cannot write the log')
})

test('the self-test reports a remaining problem instead of saying OK', async () => {
  const out = await (await live({ inventoryPolicy: false })).exec(fix)
  assert.match(out.at(-1).rows[0].result, /^PROBLEM: .*pharmacy_inventory/)
})
