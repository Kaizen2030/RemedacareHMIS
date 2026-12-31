import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import WardMar from './WardMar'

const { db } = vi.hoisted(() => ({ db: { tables: {} } }))
vi.mock('../../supabase', () => {
  const from = (t) => {
    const q = { select: () => q, eq: () => q, in: () => q, gte: () => q, gt: () => q, ilike: () => q, order: () => q, limit: () => q,
      then: (res, rej) => Promise.resolve({ data: db.tables[t] || [], error: null }).then(res, rej) }
    return q
  }
  return { default: { from, rpc: () => Promise.resolve({ data: 0, error: null }) } }
})

describe('ward medication chart', () => {
  it('shows a saline drip ordered in emergency before admission, and lets the nurse give it', async () => {
    db.tables = {
      mar_doses: [],
      ward_stock_moves: [{ id: 1, quantity: 1, created_at: '2026-12-30T08:00:00Z', performed_by_name: 'Nurse Achieng', ward_stock: { drug_name: 'Ceftriaxone 1g', ward: 'Emergency pharmacy' } }],
    }
    const saline = { id: 'rx1', drug_name: 'Sodium Chloride 0.9% 1L', dosage: '1 L', route: 'IV', frequency: 'Over 1 hour', status: 'Pending', created_at: '2026-12-29T09:00:00Z', prescribed_by: 'Dr. Esther Mutua' }
    render(<WardMar hospitalId="h1" visitId="v1" patientId="p1" prescriptions={[saline]} wardName="ICU" />)
    expect(await screen.findByText('Drugs this stay (2)')).toBeTruthy()
    expect(screen.getAllByText(/Sodium Chloride 0.9% 1L/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Waiting for pharmacy/)).toBeTruthy()
    expect(screen.getByText(/Given from Emergency pharmacy stock/)).toBeTruthy()
    expect(screen.getByRole('option', { name: /Sodium Chloride 0.9% 1L/ })).toBeTruthy()
  })
})
