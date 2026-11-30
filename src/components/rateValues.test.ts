import { describe, expect, it } from 'vitest';
import { valuesAtRates } from './RateValues';

describe('valuesAtRates', () => {
  const prices = { low: 2252, avg: 2874.49, high: 3364 };

  it('values the quantity at each of the day’s prices', () => {
    expect(valuesAtRates(50, prices)).toEqual({ low: 112600, avg: 143724.5, high: 168200 });
  });

  it('applies the same charges to every rate', () => {
    expect(valuesAtRates(10, { low: 2000, avg: 2500, high: 3000 }, 10)).toEqual({ low: 18000, avg: 22500, high: 27000 });
  });

  it('leaves out rates with no price, and everything for an unusable quantity', () => {
    expect(valuesAtRates(10, { low: null, avg: 2500, high: 3000 })).toEqual({ low: null, avg: 25000, high: 30000 });
    expect(valuesAtRates(0, prices)).toEqual({ low: null, avg: null, high: null });
  });
});
