import { afterEach, describe, expect, it } from 'vitest';
import type { AuctionRecord } from '../data/types';
import { setLangForTests } from '../i18n';
import { latestComparison } from './analytics';
import { buildPriceSummary, whatsAppLink } from './share';

// Fictional records.
function rec(p: Partial<AuctionRecord>): AuctionRecord {
  return { id: '1', date: '2026-01-05', auctioneer: 'Sample Auctioneer A', lots: 100, arrived: 1000, sold: 1000, max: 3000, min: 2000, avg: 2500, status: 'ok', issues: [], ...p };
}

const URL = 'https://example.github.io/elakka-today/';

describe('buildPriceSummary', () => {
  afterEach(() => setLangForTests('en'));

  it('summarises the latest day with change, range, auctioneer and source', () => {
    const today = [rec({ id: '2', date: '2026-01-07', avg: 2600, max: 3100, min: 2100 })];
    const comparison = latestComparison([rec({ date: '2026-01-05', avg: 2500 }), ...today]);
    if (!comparison) throw new Error('no comparison');
    const text = buildPriceSummary({ comparison, sessions: today, url: URL });
    expect(text).toBe(
      [
        '🌿 Cardamom auction price · 07-01-2026',
        'Average: ₹2,600.00/kg (▲ ₹100.00, 4.00% vs 05-01-2026)',
        'High ₹3,100 · Low ₹2,100',
        '1 auction · Sample Auctioneer A',
        'Published auction results (Spices Board India), not live bidding.',
        URL,
      ].join('\n'),
    );
  });

  it('gives a count instead of names when many auctioneers sold that day', () => {
    const day = ['A', 'B', 'C'].map((a, i) => rec({ id: String(i), auctioneer: `Auctioneer ${a}` }));
    const comparison = latestComparison(day);
    if (!comparison) throw new Error('no comparison');
    const text = buildPriceSummary({ comparison, sessions: day, url: URL });
    expect(text).toContain('3 auctions\n');
    expect(text).not.toContain('Auctioneer A');
    expect(text).not.toContain('▲'); // no earlier day to compare with
  });

  it('writes the message in Malayalam when the app is in Malayalam', () => {
    setLangForTests('ml');
    const comparison = latestComparison([rec({})]);
    if (!comparison) throw new Error('no comparison');
    const text = buildPriceSummary({ comparison, sessions: [rec({})], url: URL });
    expect(text).toContain('ഏലം ലേല വില');
    expect(text).toContain('/കിലോ');
  });
});

describe('whatsAppLink', () => {
  it('encodes the message for wa.me', () => {
    expect(whatsAppLink('Price ₹2,600\nok')).toBe('https://wa.me/?text=Price%20%E2%82%B92%2C600%0Aok');
  });
});
