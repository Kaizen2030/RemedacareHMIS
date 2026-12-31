import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PharmacyControls from './PharmacyControls'

const { db } = vi.hoisted(() => ({ db: { tables: {}, writes: [], rpcs: [] } }))
vi.mock('../supabase', () => {
  const from = (t) => {
    const q = {
      select: () => q, eq: () => q, is: () => q, in: () => q, order: () => q, limit: () => q, range: () => q, or: () => q, gt: () => q, gte: () => q, lt: () => q,
      insert: (row) => { db.writes.push([t, row]); return Promise.resolve({ error: null }) },
      then: (res, rej) => Promise.resolve(t === 'stock_locations' && !db.tables[t] ? { data: null, error: { message: 'relation does not exist' } } : { data: db.tables[t] || [], error: null }).then(res, rej),
    }
    return q
  }
  const rpc = (name, args) => {
    db.rpcs.push([name, args])
    if (name === 'cd_balances') return Promise.resolve({ data: db.tables.balances, error: null })
    if (name === 'dept_give') return Promise.resolve({ data: { billing: 'no_patient', amount: 150 }, error: null })
    if (name === 'stock_flow') return Promise.resolve({ data: db.tables.flow || [], error: null })
    if (name === 'pharm_is_staff') return Promise.resolve({ data: true, error: null })
    return Promise.resolve({ data: null, error: null })
  }
  return { default: { from, rpc, auth: { getUser: () => Promise.resolve({ data: { user: { id: 'me' } } }) } } }
})
vi.mock('../context', () => ({ useHospital: () => ({ hospitalId: 'h1', userRole: 'Doctor' }) }))
vi.mock('../components/PatientSearch', () => ({ default: () => null }))

beforeEach(() => {
  db.writes = []; db.rpcs = []
  db.tables = {
    pharmacy_inventory: [{ id: 'm', drug_name: 'Morphine 10mg', controlled_drug: true }, { id: 'a', drug_name: 'Amoxicillin' }],
    wards: [{ name: 'Surgical Ward' }],
    balances: [{ inventory_id: 'm', drug_name: 'Morphine 10mg', location: 'Pharmacy', balance: 18, unwitnessed: 1, last_check_at: null }],
    cd_register: [{ id: 'e1', drug_name: 'Morphine 10mg', location: 'Pharmacy', entry_type: 'receipt', delta: 20, balance_after: 20, quantity: 20, recorded_by: 'someone', recorded_by_name: 'Paul', created_at: new Date().toISOString() }],
    ward_stock: [{ id: 'w1', drug_name: 'Amoxicillin', par_level: 40, quantity: 10, inventory_id: 'a' }],
  }
})

describe('controlled drugs and ward stock', () => {
  it('shows balances, previews the new balance and records a receipt', async () => {
    render(<PharmacyControls />)
    expect(await screen.findByText('1 not witnessed')).toBeTruthy()
    expect(screen.getByText('Never counted')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '5' } })
    expect(await screen.findByText('New balance 23')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Record entry' }))
    await waitFor(() => expect(db.writes.find((w) => w[0] === 'cd_register')[1]).toMatchObject({ inventory_id: 'm', location: 'Pharmacy', entry_type: 'receipt', quantity: 5 }))
  })

  it('witnesses another person\'s entry with your name', async () => {
    render(<PharmacyControls />)
    fireEvent.change(await screen.findByLabelText('Your name (for signatures)'), { target: { value: 'Nadia' } })
    fireEvent.click(screen.getByRole('tab', { name: 'Waiting for witness' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Witness' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'cd_witness')[1]).toEqual({ p_entry: 'e1', p_name: 'Nadia' }))
  })

  it('ward stock below par can be topped up', async () => {
    render(<PharmacyControls />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Ward stock' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Request top-up (1 below par)' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'ward_topup_create')[1]).toEqual({ p_hospital: 'h1', p_ward: 'Surgical Ward' }))
  })
})

describe('department stock (docs/sql/56 installed)', () => {
  beforeEach(() => {
    localStorage.clear()
    db.tables.stock_locations = [{ id: 'l1', name: 'Emergency', kind: 'department', departments: [], active: true }, { id: 'l2', name: 'Maternity pharmacy', kind: 'satellite', departments: ['Maternity'], active: true }]
    db.tables.ward_stock = [{ id: 'w1', ward: 'Emergency', drug_name: 'Adrenaline 1mg inj', par_level: 20, quantity: 6, inventory_id: 'a', ward_stock_batches: [{ batch_number: 'A1', expiry_date: '2020-01-01', quantity: 2 }, { batch_number: 'A2', expiry_date: '2099-01-01', quantity: 4 }] }]
    db.tables.ward_stock_moves = [{ id: 7, kind: 'use', quantity: 1, order_status: 'pending', ordered_by: 'Dr Dan', patient_label: 'Unknown male', billing: 'no_patient', created_at: new Date().toISOString(), ward_stock: { ward: 'Emergency', drug_name: 'Adrenaline 1mg inj' } }]
    db.tables.ward_topup_requests = [{ id: 'r1', ward: 'Emergency', from_location: 'Main pharmacy', status: 'issued', urgency: 'emergency', requested_at: new Date().toISOString(), issued_at: new Date().toISOString(), lines: [{ inventory_id: 'a', drug_name: 'Adrenaline 1mg inj', requested: 10, issued: 10 }] }]
  })

  it('shows what a place has, flags expired stock, and gives to an unknown patient before any bill', async () => {
    render(<PharmacyControls />)
    expect(await screen.findByText('2 expired')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Actions for Adrenaline 1mg inj' }), { target: { value: 'give' } })
    fireEvent.change(await screen.findByLabelText('Or unknown patient'), { target: { value: 'Unknown female, RTA' } })
    fireEvent.click(screen.getByRole('button', { name: 'Give' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'dept_give')[1]).toMatchObject({ p_stock: 'w1', p_qty: 1, p_patient: null, p_patient_label: 'Unknown female, RTA' }))
    expect(await screen.findByText(/then it is billed/)).toBeTruthy()
  })

  it('a request starts with everything that is low', async () => {
    render(<PharmacyControls />)
    fireEvent.click(await screen.findByRole('button', { name: 'Request drugs (1 low)' }))
    fireEvent.change(await screen.findByLabelText('How soon'), { target: { value: 'emergency' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'stock_request_create')[1]).toMatchObject({ p_to: 'Emergency', p_from: 'Main pharmacy', p_urgency: 'emergency', p_lines: [{ inventory_id: 'a', quantity: 14 }] }))
  })

  it('a short delivery needs an explanation', async () => {
    render(<PharmacyControls />)
    fireEvent.click(await screen.findByRole('tab', { name: /Requests/ }))
    fireEvent.change(await screen.findByLabelText('Arrived Adrenaline 1mg inj'), { target: { value: '9' } })
    expect(screen.getByRole('button', { name: 'Confirm arrived' }).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Note or reason'), { target: { value: 'One broken' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm arrived' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'stock_receive')[1]).toMatchObject({ p_request: 'r1', p_received: { a: 9 }, p_note: 'One broken' }))
  })

  it('the doctor signs a spoken order, and the flow shows what is missing', async () => {
    db.tables.flow = [{ location: 'Emergency', kind: 'department', inventory_id: 'a', drug_name: 'Adrenaline 1mg inj', opening: 0, received: 10, given: 3, dispensed: 0, sent_out: 0, expired: 0, wasted: 0, count_difference: -1, closing: 6, lost_on_way: 1, given_value: 450, unbilled_value: 150, unit_price: 150 }]
    render(<PharmacyControls />)
    fireEvent.click(await screen.findByRole('tab', { name: /To finish/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sign order' }))
    await waitFor(() => expect(db.rpcs.find((r) => r[0] === 'dept_sign_order')[1]).toMatchObject({ p_move: 7 }))
    fireEvent.click(screen.getByRole('tab', { name: 'Drug flow' }))
    expect(await screen.findByText('KES 300')).toBeTruthy()      // 2 missing at 150
    expect(screen.getByText('KES 450')).toBeTruthy()
  })
})
