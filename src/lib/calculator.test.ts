import { describe, expect, it } from 'vitest';
import { estimateValue, isEstimate, parseAmount } from './calculator';

describe('parseAmount', () => {
  it.each([
    ['50', 50],
    ['1,250.5', 1250.5],
    [' 2 876.80 ', 2876.8],
    ['.5', 0.5],
  ])('reads %j', (raw, value) => {
    expect(parseAmount(raw)).toBe(value);
  });

  it.each(['', 'abc', '1.2.3', '-5', '5kg'])('rejects %j', (raw) => {
    expect(parseAmount(raw)).toBeNull();
  });
});

describe('estimateValue', () => {
  it('multiplies quantity by price', () => {
    const e = estimateValue(50, 2876.8);
    expect(isEstimate(e) && e).toMatchObject({ gross: 143840, charges: 0, net: 143840 });
  });

  it('subtracts the charges the user entered', () => {
    const e = estimateValue(100, 2500, 1.5);
    expect(isEstimate(e) && e).toMatchObject({ gross: 250000, charges: 3750, net: 246250 });
  });

  it('rounds to paise', () => {
    const e = estimateValue(0.333, 2876.8);
    expect(isEstimate(e) && e.gross).toBe(957.97);
  });

  it('says which input is wrong', () => {
    expect(estimateValue(null, 2500)).toBe('quantity');
    expect(estimateValue(0, 2500)).toBe('quantity');
    expect(estimateValue(2_000_000, 2500)).toBe('quantity');
    expect(estimateValue(50, null)).toBe('price');
    expect(estimateValue(50, 0)).toBe('price');
    expect(estimateValue(50, 2500, 150)).toBe('charges');
  });
});
