// docs/sql/55: hospital members can add drug photos; outsiders cannot, and nobody can change or delete them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const sql = readFileSync(new URL('../../../docs/sql/55_drug_photos.sql', import.meta.url), 'utf8')
const U = 'aaaaaaaa-0000-4000-8000-000000000001'
const OUT = 'aaaaaaaa-0000-4000-8000-000000000002'

test('drug photo storage', async () => {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema storage;
    create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $$;
    create table hospital_users (user_id uuid, hospital_id uuid, role text, active boolean, is_primary boolean);
    insert into hospital_users values ('${U}', gen_random_uuid(), 'admin', true, true);
    create table pharmacy_inventory (id uuid);
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);
    alter table storage.objects enable row level security;
    grant usage on schema auth, storage, public to authenticated; grant select on hospital_users to authenticated;
    grant select, insert, update, delete on storage.objects to authenticated;`)
  for (let i = 0; i < 2; i += 1) assert.match((await db.exec(sql)).at(-1).rows[0].result, /^OK/)
  assert.equal((await db.query('select * from storage.objects')).rows.length, 0, 'the self-test leaves nothing behind')
  const as = (u, q) => db.exec(`select set_config('request.jwt.claims', '{"sub":"${u}"}', false); set role authenticated; ${q}`).finally(() => db.exec('reset role'))
  const add = "insert into storage.objects (bucket_id, name) values ('drug-images', 'a.webp')"
  await as(U, add)
  await assert.rejects(as(OUT, add), /row-level security/)
  await as(U, "update storage.objects set name = 'b.webp'; delete from storage.objects")
  assert.deepEqual((await db.query('select name from storage.objects')).rows, [{ name: 'a.webp' }])
})
