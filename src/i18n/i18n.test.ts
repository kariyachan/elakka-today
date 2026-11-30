import { afterEach, describe, expect, it } from 'vitest';
import { en, type MessageKey } from './en';
import { ml } from './ml';
import { setLangForTests, t, tn } from './index';
import { formatKg, formatPrice, monthName } from '../lib/format';
import { periodLabel } from '../lib/analytics';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  afterEach(() => setLangForTests('en'));

  it('has a non-empty Malayalam string for every key', () => {
    for (const key of Object.keys(en) as MessageKey[]) {
      expect(ml[key]?.trim(), key).toBeTruthy();
    }
  });

  it('uses the same placeholders in both languages', () => {
    for (const key of Object.keys(en) as MessageKey[]) {
      expect(placeholders(ml[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it('switches language for text and formatters', () => {
    setLangForTests('ml');
    expect(t('nav.today')).toBe('ഇന്ന്');
    expect(formatPrice(null)).toBe('ലഭ്യമല്ല');
    expect(formatKg(1500)).toBe('1,500 കിലോ');
    expect(monthName(1)).toBe('ജനു');
    expect(periodLabel('2026-Q4', 'quarter')).toBe('2026 Q4');
    setLangForTests('en');
    expect(periodLabel('2026-Q4', 'quarter')).toBe('Q4 2026');
    expect(periodLabel('2026-11-23', 'week')).toBe('Week of 23-11-2026');
  });

  it('fills placeholders and picks plural forms', () => {
    expect(tn('common.auctionDays', 1)).toBe('1 auction day');
    expect(tn('common.auctionDays', 6)).toBe('6 auction days');
    expect(t('dash.trend', { n: 90 })).toBe('Price trend, last 90 days');
  });
});
