// Kenya statutory payroll deductions, monthly. The rates live here as defaults; the hospital can change them in
// Payroll → Statutory rates when the law changes (saved with the date they start), with no code change.
//   NSSF (NSSF Act 2013, year 3 from Feb 2025): 6% employee + 6% employer, Tier I up to KES 8,000, Tier II up to 72,000
//   SHIF (Social Health Insurance Act 2023): 2.75% of gross, at least KES 300
//   Affordable Housing Levy: 1.5% employee + 1.5% employer
//   PAYE: monthly bands, personal relief KES 2,400. NSSF, SHIF and the housing levy come off before PAYE
//         (Tax Laws (Amendment) Act 2024).
// NHIF ended in October 2024: SHIF replaced it.

export const DEFAULT_RATES = {
  effective_from: '2025-02-01',
  nssf_rate: 0.06,
  nssf_lower_limit: 8000,
  nssf_upper_limit: 72000,
  shif_rate: 0.0275,
  shif_minimum: 300,
  housing_rate: 0.015,
  personal_relief: 2400,
  // [upper limit of the band (null = no limit), rate]
  paye_bands: [[24000, 0.10], [32333, 0.25], [500000, 0.30], [800000, 0.325], [null, 0.35]],
  deduct_before_paye: true,
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export function mergeRates(saved = {}) {
  const r = { ...DEFAULT_RATES, ...(saved || {}) }
  if (!Array.isArray(r.paye_bands) || !r.paye_bands.length) r.paye_bands = DEFAULT_RATES.paye_bands
  return r
}

/** Tax on a monthly taxable pay, before relief. */
export function payeBeforeRelief(taxable, bands = DEFAULT_RATES.paye_bands) {
  let tax = 0
  let lower = 0
  for (const [upper, rate] of bands) {
    if (taxable <= lower) break
    const top = upper == null ? taxable : Math.min(taxable, upper)
    tax += (top - lower) * rate
    if (upper == null) break
    lower = upper
  }
  return round2(tax)
}

/** One employee's month. gross = basic + allowances; other = loans, SACCO, advances (after tax). */
export function kenyaPayslip(gross, { other = 0, rates } = {}) {
  const r = mergeRates(rates)
  const g = Math.max(0, Number(gross) || 0)
  const tier1 = Math.min(g, r.nssf_lower_limit) * r.nssf_rate
  const tier2 = Math.max(0, Math.min(g, r.nssf_upper_limit) - r.nssf_lower_limit) * r.nssf_rate
  const nssf = g > 0 ? round2(tier1 + tier2) : 0
  const shif = g > 0 ? round2(Math.max(r.shif_minimum, g * r.shif_rate)) : 0
  const housing = round2(g * r.housing_rate)
  const taxable = round2(Math.max(0, g - nssf - (r.deduct_before_paye ? shif + housing : 0)))
  const before = payeBeforeRelief(taxable, r.paye_bands)
  const paye = round2(Math.max(0, before - r.personal_relief))
  const otherDed = Math.max(0, Number(other) || 0)
  const statutory = round2(nssf + shif + housing + paye)
  const total = round2(statutory + otherDed)
  return {
    gross: round2(g), nssf, shif, housing, taxable, paye, relief: round2(Math.min(before, r.personal_relief)), other: round2(otherDed),
    statutory, deductions: total, net: round2(g - total),
    employer: { nssf, housing, total: round2(nssf + housing) },
    rates_from: r.effective_from,
  }
}
