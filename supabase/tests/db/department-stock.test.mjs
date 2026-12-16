// docs/sql/56: satellite pharmacies and department stock — requests, sends, partial arrivals, giving first and billing after.
import { describe, it, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const H = '11111111-1111-1111-1111-111111111111'
const NURSE = '00000000-0000-0000-0000-0000000000c1', REC = '00000000-0000-0000-0000-0000000000a1'
const PHARM = '00000000-0000-0000-0000-0000000000e1', PHARM2 = '00000000-0000-0000-0000-0000000000e3', DOC = '00000000-0000-0000-0000-0000000000e4', NURSE2 = '00000000-0000-0000-0000-0000000000e2'
const ADMIN = '00000000-0000-0000-0000-0000000000e9'
const JANE = '99999999-0000-0000-0000-000000000001', VISIT = '88888888-0000-0000-0000-000000000001'
const ADREN = 'aaaaaaaa-0000-0000-0000-000000000001', MORPH = 'aaaaaaaa-0000-0000-0000-000000000002', GLOVES = 'aaaaaaaa-0000-0000-0000-000000000003'

// Some live databases calculate balance_kes themselves and refuse to have it written: the same tests run on both kinds.
for (const generated of [false, true]) describe(`department stock (${generated ? 'calculated' : 'plain'} bill balance)`, () => {
  let db
  const as = (user) => db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user || ''}', false);${user ? ' set role authenticated;' : ''}`)
  const one = async (sql, p) => (await db.query(sql, p)).rows[0]
  const val = async (sql, p) => Object.values((await one(sql, p)) || {})[0]
  const refused = async (promise, re) => { let msg = null; try { await promise } catch (e) { msg = e.message } assert.ok(msg, `should have been refused: ${re}`); assert.match(msg, re) }
  const main = async (id) => { await as(null); return Number(await val('select quantity_in_stock from pharmacy_inventory where id = $1', [id])) }
  const stock = (loc, id) => one('select * from ward_stock where ward = $1 and inventory_id = $2', [loc, id])
  const lines = (...l) => JSON.stringify(l.map(([inventory_id, quantity]) => ({ inventory_id, quantity })))
  const send = (from, to, l, note = null) => val('select stock_send($1, $2, $3, $4, $5, $6)', [H, from, to, l, note, 'Paul'])

  before(async () => {
    db = new PGlite()
    await db.exec(read('./stub.sql'))
    await db.exec(`insert into auth.users values ('${PHARM}', 'ph@a.ke'), ('${PHARM2}', 'ph2@a.ke'), ('${DOC}', 'doc@a.ke'), ('${NURSE2}', 'n2@a.ke'), ('${ADMIN}', 'boss@a.ke');
      insert into hospital_users(user_id, hospital_id, role) values ('${PHARM}', '${H}', 'Pharmacist'), ('${PHARM2}', '${H}', 'Pharmacist'), ('${DOC}', '${H}', 'Doctor'), ('${NURSE2}', '${H}', 'Nurse'), ('${ADMIN}', '${H}', 'admin');
      insert into staff(hospital_id, email, full_name, role, status) values ('${H}', 'ph@a.ke', 'Paul', 'Pharmacist', 'Active'), ('${H}', 'ph2@a.ke', 'Pia', 'Pharmacy Technician', 'Active'),
        ('${H}', 'doc@a.ke', 'Dan', 'Clinical Officer', 'Active'), ('${H}', 'n2@a.ke', 'Nadia', 'Midwife', 'Active');
      create table pharmacy_inventory (id uuid primary key, hospital_id uuid, drug_name text, generic_name text, quantity_in_stock numeric default 0, selling_price numeric);
      create table drug_batches (id uuid primary key default gen_random_uuid(), hospital_id uuid, drug_name text, batch_number text, quantity_received numeric, quantity_remaining numeric, expiry_date date, status text default 'Active');
      create table pharmacy_stock_movements (id uuid primary key default gen_random_uuid(), hospital_id uuid, inventory_id uuid, movement_type text, quantity_delta numeric, quantity_before numeric, quantity_after numeric,
        reference_type text, reason text, performed_by text, created_at timestamptz default now());
      create table wards (id uuid primary key default gen_random_uuid(), hospital_id uuid, name text);
      alter table hospital_users add column if not exists is_primary boolean;
      create table visits (id uuid primary key, hospital_id uuid, patient_id uuid, status text, created_at timestamptz default now());
      alter table invoices add column services text, add column notes text, add column insurer text;
      ${generated ? 'alter table invoices drop column balance_kes; alter table invoices add column balance_kes numeric generated always as (amount_kes - paid_kes) stored; alter table invoices add constraint invoices_status_check check (status in (\'Unpaid\', \'Paid\')), add constraint invoices_payment_method_check check (payment_method in (\'Cash\', \'M-Pesa\')), alter column status set default \'Unpaid\';' : ''}
      grant select, insert, update on pharmacy_inventory, drug_batches, visits to authenticated;
      create table notifications (id bigserial primary key, hospital_id uuid, notification_type text, title text, message text, target_path text, payload_json jsonb);
      create function record_pharmacy_inventory_movement() returns trigger language plpgsql security definer as 'begin return null; end';
      create trigger pharmacy_inventory_stock_movement after insert or update on pharmacy_inventory for each row execute function record_pharmacy_inventory_movement();`)
    await db.exec('alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;')
    await db.exec(read('../../migrations/20261114000000_payments_ledger.sql').replace(/create extension if not exists pgcrypto;/i, ''))
    await db.exec(`create or replace function public.ref_try_uuid(p text) returns uuid language plpgsql immutable as $$ begin return p::uuid; exception when others then return null; end $$;`)
    await db.exec(read('../../migrations/20261119000000_hiv_tb_maternity.sql'))
    await db.exec(read('../../../docs/sql/26_pharmacy_controls.sql'))
    await db.exec(`insert into pharmacy_inventory values ('${ADREN}', '${H}', 'Adrenaline 1mg inj', 'adrenaline', 100, 150), ('${MORPH}', '${H}', 'Morphine 10mg inj', 'morphine', 50, 200), ('${GLOVES}', '${H}', 'Gloves (pair)', 'gloves', 500, 20);
      update pharmacy_inventory set controlled_drug = true where id = '${MORPH}';
      insert into drug_batches(hospital_id, drug_name, batch_number, quantity_received, quantity_remaining, expiry_date) values
        ('${H}', 'Adrenaline 1mg inj', 'A-SOON', 8, 8, current_date + 20), ('${H}', 'Adrenaline 1mg inj', 'A-LATER', 92, 92, current_date + 400);
      insert into wards(hospital_id, name) values ('${H}', 'Emergency'), ('${H}', 'Maternity');
      insert into invoices(hospital_id, patient_id, invoice_no, amount_kes, paid_kes${generated ? '' : ', balance_kes'}) values ('${H}', '${JANE}', 'OLD-1', 700, 0${generated ? '' : ', 700'});
      insert into visits values ('${VISIT}', '${H}', '${JANE}', 'Admitted');`)
    for (let i = 0; i < 2; i += 1) assert.equal((await db.exec(read('../../../docs/sql/56_department_stock.sql'))).at(-1).rows[0].result, 'OK - department stock and bills are ready (17 checks)')
  })

  it('doctors, nurses and midwives request; reception cannot; only the pharmacy issues', async () => {
    const req = (who, l = lines([ADREN, 10])) => as(who).then(() => val("select stock_request_create($1, 'emergency', $2, 'emergency', $3, null, 'Anaphylaxis', null, 'Dan')", [H, l, JANE]))
    await refused(req(REC), /Only clinical staff/)
    const id = await req(DOC)
    assert.ok(await req(NURSE)); assert.ok(await req(NURSE2))
    await refused(req(DOC, lines([ADREN, 0])), /quantity/)
    const r = await one('select * from ward_topup_requests where id = $1', [id])
    assert.deepEqual([r.ward, r.from_location, r.urgency, r.requested_role, r.status], ['Emergency', 'Main pharmacy', 'emergency', 'Clinical Officer', 'requested'])
    await refused(db.query('select stock_request_issue($1)', [id]), /Only pharmacy staff/)
    await refused(db.query("insert into ward_topup_requests(hospital_id, ward, lines) values ($1, 'Emergency', '[]')", [H]), /permission denied/)
    await as(PHARM)
    await db.query('select stock_request_issue($1, null, $2)', [id, 'Paul'])
    assert.equal(await main(ADREN), 90)
    assert.equal(Number((await stock('Emergency', ADREN)).quantity), 0, 'not there until someone confirms')
    await as(PHARM); await refused(db.query('select stock_receive($1)', [id]), /cannot also confirm/)
    await as(NURSE)
    await refused(db.query('select stock_receive($1, $2)', [id, JSON.stringify({ [ADREN]: 9 })]), /write what happened/)
    await db.query("select stock_receive($1, $2, 'One ampoule broken', 'Nora')", [id, JSON.stringify({ [ADREN]: 9 })])
    assert.equal(Number((await stock('Emergency', ADREN)).quantity), 9)
    assert.deepEqual((await db.query('select batch_number, b.quantity from ward_stock_batches b join ward_stock w on w.id = b.ward_stock_id where w.inventory_id = $1 order by expiry_date', [ADREN])).rows.map((b) => [b.batch_number, Number(b.quantity)]), [['A-SOON', 8], ['A-LATER', 1]])
    await as(null)
    assert.ok(await one("select 1 from notifications where title = 'EMERGENCY drug request: Emergency'"))
    assert.ok(await one("select 1 from notifications where title = 'Stock missing on the way: Emergency'"))
    assert.equal(await val('select reason from pharmacy_stock_movements where inventory_id = $1 and quantity_delta < 0', [ADREN]), 'Sent to Emergency')
  })

  it('a nurse gives first; one unpaid bill per visit grows by itself; the doctor signs the verbal order', async () => {
    await as(NURSE)
    const s = await stock('Emergency', ADREN)
    await refused(db.query('select dept_give($1, 1)', [s.id]), /describe the unknown patient/)
    const g = (qty, patient, label, by) => val("select dept_give($1, $2, $3, null, $4, $5, 'IM stat', null, 'Nora')", [s.id, qty, patient, label, by])
    const a = await g(2, JANE, null, 'Dr Dan')
    assert.deepEqual([a.billing, Number(a.amount), Number(a.balance), a.order_status], ['billed', 300, 7, 'pending'])
    const b = await g(1, JANE, null, null)
    assert.equal(b.invoice_no, a.invoice_no, 'same bill')
    await as(null)
    const bill = await one('select * from invoices where invoice_no = $1', [a.invoice_no])
    assert.deepEqual([Number(bill.amount_kes), Number(bill.balance_kes), bill.status, bill.visit_id, JSON.parse(bill.services).length], [450, 450, 'Pending', VISIT, 2])
    await as(NURSE); await refused(db.query('select dept_sign_order($1)', [a.move_id]), /Only a doctor/)
    await as(DOC); await db.query("select dept_sign_order($1, 'Dan')", [a.move_id])
    assert.equal(await val('select order_status from ward_stock_moves where id = $1', [a.move_id]), 'signed')
    // undo: stock back, charge off; not by another nurse
    await as(NURSE2); await refused(db.query("select dept_undo_give($1, 'x')", [b.move_id]), /Only the person/)
    await as(NURSE); await db.query("select dept_undo_give($1, 'Wrong patient', 'Nora')", [b.move_id])
    await refused(db.query("select dept_undo_give($1, 'again')", [b.move_id]), /once/)
    assert.equal(Number((await stock('Emergency', ADREN)).quantity), 7)
    await as(null); assert.equal(Number(await val('select amount_kes from invoices where id = $1', [bill.id])), 300)
    // after a payment a new bill starts, and the paid line cannot be undone quietly
    await db.exec(`update invoices set paid_kes = 300, status = 'Paid' where id = '${bill.id}'`)
    await as(NURSE); await refused(db.query("select dept_undo_give($1, 'x')", [a.move_id]), /refund/)
    assert.notEqual((await g(1, JANE, null, null)).invoice_no, a.invoice_no)
  })

  it('an unknown patient is treated now and billed when identified; unbilled items are only counted', async () => {
    await as(NURSE)
    const s = await stock('Emergency', ADREN)
    const u = await val("select dept_give($1, 1, null, null, 'Unknown male, RTA')", [s.id])
    assert.equal(u.billing, 'no_patient')
    const l = await val('select dept_link_patient($1, $2)', [u.move_id, JANE])
    assert.deepEqual([l.billing, Number(l.amount)], ['billed', 150])
    await refused(db.query('select dept_link_patient($1, $2)', [u.move_id, JANE]), /already has/)
    await as(PHARM)
    const id = await send('Main pharmacy', 'Emergency', lines([GLOVES, 50]))
    await db.query('update ward_stock set bill_patient = false where inventory_id = $1', [GLOVES])
    await as(NURSE); await db.query('select stock_receive($1)', [id])
    const gl = await val('select dept_give($1, 2, $2)', [(await stock('Emergency', GLOVES)).id, JANE])
    assert.deepEqual([gl.billing, gl.invoice_no], ['not_billed', null])
  })

  it('SHA patients: the department bill carries the same payer', async () => {
    await as(null)
    const P = '99999999-0000-0000-0000-0000000000aa', V = '88888888-0000-0000-0000-0000000000aa'
    await db.exec(`insert into patients(id, hospital_id, full_name) values ('${P}', '${H}', 'Sha Patient'); insert into visits values ('${V}', '${H}', '${P}', 'Doctor');
      insert into invoices(hospital_id, patient_id, visit_id, invoice_no, amount_kes, payment_method, insurer, status) values ('${H}', '${P}', '${V}', 'INV-1', 500, 'SHA', 'SHA', 'Pending')`)
    await as(NURSE)
    const g = await val('select dept_give($1, 1, $2)', [(await stock('Emergency', ADREN)).id, P])
    await as(null)
    const b = await one('select payment_method, insurer, visit_id from invoices where invoice_no = $1', [g.invoice_no])
    assert.deepEqual([b.payment_method, b.insurer, b.visit_id], ['SHA', 'SHA', V])
  })

  it('controlled medicines: registers follow the stock, patient and prescriber are needed, short deliveries are stopped', async () => {
    await as(PHARM)
    await db.query("insert into cd_register(hospital_id, inventory_id, entry_type, quantity) values ($1, $2, 'receipt', 50)", [H, MORPH])
    let id = await send('Main pharmacy', 'Emergency', lines([MORPH, 5]))
    await as(NURSE); await refused(db.query("select stock_receive($1, $2, 'one missing')", [id, JSON.stringify({ [MORPH]: 4 })]), /controlled medicine/)
    await as(PHARM); await db.query("select stock_cancel($1, 'Recount')", [id])
    assert.equal(await main(MORPH), 50)
    await as(PHARM); id = await send('Main pharmacy', 'Emergency', lines([MORPH, 5]))
    await as(NURSE); await db.query('select stock_receive($1)', [id])
    const s = await stock('Emergency', MORPH)
    await refused(db.query("select dept_give($1, 1, null, null, 'Unknown')", [s.id]), /register the patient/)
    await refused(db.query('select dept_give($1, 1, $2)', [s.id, JANE]), /who ordered/)
    await db.query("select dept_give($1, 1, $2, null, null, 'Dr Dan')", [s.id, JANE])
    await db.query("select stock_send($1, 'Emergency', 'Maternity', $2, null, 'Nora')", [H, lines([MORPH, 2])])
    const bal = Object.fromEntries((await db.query('select location, balance from cd_balances($1)', [H])).rows.map((r) => [r.location, Number(r.balance)]))
    assert.deepEqual(bal, { Pharmacy: 45, Emergency: 2, Maternity: 2 })
    await refused(db.query('select dept_give($1, 9, $2, null, null, $3)', [s.id, JANE, 'Dr Dan']), /Only 2/)
  })

  it('returns go back to the main shelf and batch once the pharmacy confirms; expired stock cannot be given', async () => {
    const before = await main(ADREN)
    await as(NURSE)
    await refused(send('Emergency', 'Main pharmacy', lines([ADREN, 1])), /why/)
    const id = await send('Emergency', 'Main pharmacy', lines([ADREN, 1]), 'Overstocked')
    await as(NURSE2); await refused(db.query('select stock_receive($1)', [id]), /Only pharmacy staff/)
    const batches = async () => { await as(null); return Number(await val("select sum(quantity_remaining) from drug_batches")) }
    const b0 = await batches()
    await as(PHARM); await db.query('select stock_receive($1)', [id])
    assert.equal(await main(ADREN), before + 1); assert.equal(await batches(), b0 + 1)
    await as(null); await db.exec('update ward_stock_batches set expiry_date = current_date - 1')
    await as(NURSE)
    const s = await stock('Emergency', ADREN)
    await refused(db.query('select dept_give($1, 1, $2)', [s.id, JANE]), /has expired/)
    await db.query("select dept_remove($1, 'expired', $2)", [s.id, s.quantity])
    await refused(db.query("insert into ward_stock_moves(hospital_id, ward_stock_id, kind, quantity) values ($1, $2, 'return', 1)", [H, s.id]), /Department stock/)
    await refused(db.query('select stock_bill(1)'), /permission denied/)
  })

  it('a satellite pharmacy dispenses from its own shelf', async () => {
    await as(NURSE); await refused(db.query("insert into stock_locations(hospital_id, name, kind) values ($1, 'OPD pharmacy', 'satellite')", [H]), /row-level/)
    await as(PHARM); await db.query("insert into stock_locations(hospital_id, name, kind, departments) values ($1, 'OPD pharmacy', 'satellite', '{OPD}')", [H])
    const id = await send('main pharmacy', 'OPD pharmacy', lines([ADREN, 20]))
    await as(NURSE); await refused(db.query('select stock_receive($1)', [id]), /Only pharmacy staff/)
    await as(PHARM2); await db.query('select stock_receive($1)', [id])
    const m = await main(ADREN)
    await as(PHARM2)
    const d = await val("select dept_dispense($1, 'OPD pharmacy', $2, 3, 'RX-9', 'rx1', $3)", [H, ADREN, JANE])
    assert.equal(Number(d.balance), 17); assert.ok(d.batches[0].batch_number)
    assert.equal(await main(ADREN), m, 'the main shelf does not move')
    await as(PHARM2); await refused(db.query("select dept_dispense($1, 'Maternity', $2, 1)", [H, ADREN]), /not a pharmacy/)
    await as(NURSE); await refused(db.query("select dept_dispense($1, 'OPD pharmacy', $2, 1)", [H, ADREN]), /Only pharmacy/)
  })

  it('the flow adds up at every place, and a count shows what is missing', async () => {
    await as(NURSE)
    const g = await stock('Emergency', GLOVES)
    const c = await val("select dept_count($1, 45, 'Not recorded at night', 'Nora')", [g.id])
    assert.equal(Number(c.variance), -3)
    const rows = (await db.query("select * from stock_flow($1, now() - interval '1 day', now() + interval '1 minute')", [H])).rows
    const n = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)]))
    for (const r of rows) { const x = n(r); assert.equal(x.opening + x.received - x.given - x.dispensed - x.sent_out - x.expired - x.wasted + x.count_difference, x.closing, `${r.location} ${r.drug_name}`) }
    const gl = n(rows.find((r) => r.location === 'Emergency' && r.drug_name.startsWith('Gloves')))
    assert.deepEqual([gl.received, gl.given, gl.count_difference, gl.closing], [50, 2, -3, 45])
    const ad = n(rows.find((r) => r.location === 'Emergency' && r.drug_name.startsWith('Adren')))
    assert.deepEqual([ad.lost_on_way, ad.unbilled_value], [1, 0])
    const mainRow = n(rows.find((r) => r.location === 'Main pharmacy' && r.drug_name.startsWith('Adren')))
    assert.deepEqual([mainRow.sent_out, mainRow.dispensed], [30, 0])
    await as(REC); await refused(db.query("select * from stock_flow($1, now() - interval '1 day', now())", [H]), /do not have access/)
  })

  it('new bills and payments work on both kinds of database, and old balances are kept', async () => {
    await as(null)
    assert.equal(Number(await val("select balance_kes from invoices where invoice_no = 'OLD-1'")), 700)
    await db.exec(`insert into invoices(hospital_id, patient_id, invoice_no, amount_kes, paid_kes, balance_kes, status) values ('${H}', '${JANE}', 'NEW-1', 400, 0, 400, 'Pending');
      insert into invoices(hospital_id, patient_id, invoice_no, amount_kes) values ('${H}', '${JANE}', 'NEW-2', 250); update invoices set paid_kes = 400 where invoice_no = 'NEW-1'`)
    const rows = (await db.query("select balance_kes, status from invoices where invoice_no like 'NEW-%' order by invoice_no")).rows.map((r) => [Number(r.balance_kes), r.status])
    assert.deepEqual(rows[0], [0, 'Paid']); if (generated) assert.equal(rows[1][0], 250)
  })

  it('every treating job title can ask; only prescribers can sign', async () => {
    const can = async (title) => {
      await as(null); await db.query("update staff set role = $1 where email = 'doc@a.ke'", [title]); await db.query('update hospital_users set role = $1 where user_id = $2', [title, DOC])
      const signs = await val("select set_config('request.jwt.claim.sub', $1, false) is not null and stock_prescriber($2)", [DOC, H])
      await as(DOC); return [await val('select stock_can_access($1)', [H]), signs]
    }
    for (const t of ['Anaesthetist', 'Dentist', 'Registrar', 'Medical Officer', 'Intern', 'Gynaecologist', 'Paediatrician', 'Consultant']) assert.deepEqual(await can(t), [true, true], t)
    for (const t of ['Nurse', 'Midwife', 'Radiographer', 'Microbiologist', 'Lab Technician', 'Pharmacy Intern']) assert.deepEqual(await can(t), [true, false], t)
    for (const t of ['Receptionist', 'Cashier', 'HR Officer', 'Internal Auditor', 'Mortuary Attendant']) assert.deepEqual(await can(t), [false, false], t)
  })

  it('older apps keep working through the old functions', async () => {
    await as(PHARM)
    const ws = await one("insert into ward_stock(hospital_id, ward, inventory_id, par_level) values ($1, 'Maternity', $2, 10) returning *", [H, GLOVES])
    await as(NURSE); const id = await val("select ward_topup_create($1, 'Maternity')", [H])
    await as(PHARM); await db.query('select ward_topup_issue($1, $2)', [id, JSON.stringify({ [ws.id]: 10 })])
    await as(NURSE); await db.query('select ward_topup_receive($1)', [id])
    await db.query("insert into ward_stock_moves(hospital_id, ward_stock_id, kind, quantity, patient_id, amount, billing) values ($1, $2, 'use', 2, $3, 9999, 'billed')", [H, ws.id, JANE])
    const m = await one("select amount, billing, balance_after from ward_stock_moves where ward_stock_id = $1 and kind = 'use'", [ws.id])
    assert.deepEqual([m.amount, m.billing, Number(m.balance_after)], [null, 'not_billed', 8])
  })
})
