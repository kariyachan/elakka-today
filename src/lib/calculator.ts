// Selling-value estimate (BRD FR-008): quantity × price, with optional charges the user
// enters themselves. The result is an estimate, never a confirmed transaction value (BR-008).

export const LIMITS = Object.freeze({
  maxKg: 1_000_000,
  maxPricePerKg: 100_000,
  maxChargesPct: 100,
});

/** Parse a number typed by a user: allows Indian digit grouping ("1,250.5") and spaces. */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[,\s]/g, '');
  if (s === '' || !/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface Estimate {
  kg: number;
  pricePerKg: number;
  chargesPct: number;
  gross: number;
  charges: number;
  net: number;
}

export type EstimateError = 'quantity' | 'price' | 'charges';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Returns the estimate, or which input is invalid. */
export function estimateValue(kg: number | null, pricePerKg: number | null, chargesPct: number | null = 0): Estimate | EstimateError {
  if (kg === null || kg <= 0 || kg > LIMITS.maxKg) return 'quantity';
  if (pricePerKg === null || pricePerKg <= 0 || pricePerKg > LIMITS.maxPricePerKg) return 'price';
  const pct = chargesPct ?? 0;
  if (pct < 0 || pct > LIMITS.maxChargesPct) return 'charges';
  const gross = round2(kg * pricePerKg);
  const charges = round2((gross * pct) / 100);
  return { kg, pricePerKg, chargesPct: pct, gross, charges, net: round2(gross - charges) };
}

export function isEstimate(v: Estimate | EstimateError): v is Estimate {
  return typeof v === 'object';
}
