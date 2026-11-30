import { describe, expect, it } from 'vitest';
import type { AuctionRecord } from '../data/types';
import { aggregateByPeriod, auctioneerLatest, previousSessionAvg, latestComparison, monthlyByYear, periodKey, rangePosition, totals, volatilityLabel, weekStart, weekSummary } from './analytics';
import { formatDate, formatPercent, formatPrice, formatWeekday } from './format';

// Fictional records.
function rec(p: Partial<AuctionRecord>): AuctionRecord {
  return {
    id: '1',
    date: '2026-01-05',
    auctioneer: 'Auctioneer A',
    lots: 100,
    arrived: 1000,
    sold: 1000,
    max: 3000,
    min: 2000,
    avg: 2500,
    status: 'ok',
    issues: [],
    ...p,
  };
}

describe('totals', () => {
  it('weights the average by quantity sold', () => {
    const t = totals([rec({ avg: 2000, sold: 3000 }), rec({ avg: 3000, sold: 1000 })]);
    expect(t.avg).toBe(2250);
    expect(t.sold).toBe(4000);
  });

  it('ignores unavailable minimum prices instead of treating them as zero', () => {
    const t = totals([rec({ min: null }), rec({ min: 2100 })]);
    expect(t.min).toBe(2100);
  });

  it('returns null figures for an empty set', () => {
    expect(totals([])).toMatchObject({ avg: null, min: null, max: null });
  });
});

describe('periods', () => {
  it('uses Monday as the start of the week', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // Monday
  });

  it('builds quarter keys', () => {
    expect(periodKey('2026-11-28', 'quarter')).toBe('2026-Q4');
    expect(periodKey('2026-01-01', 'quarter')).toBe('2026-Q1');
  });

  it('aggregates in ascending order', () => {
    const months = aggregateByPeriod([rec({ date: '2026-02-01' }), rec({ date: '2026-01-15' })], 'month');
    expect(months.map((m) => m.key)).toEqual(['2026-01', '2026-02']);
  });
});

describe('latestComparison', () => {
  it('compares the latest auction day with the previous one', () => {
    const c = latestComparison([
      rec({ date: '2026-01-05', avg: 2000 }),
      rec({ date: '2026-01-07', avg: 2100, sold: 500 }),
      rec({ date: '2026-01-07', avg: 2400, sold: 500 }),
    ]);
    expect(c?.latest.key).toBe('2026-01-07');
    expect(c?.latest.avg).toBe(2250);
    expect(c?.change).toBe(250);
    expect(c?.changePct).toBeCloseTo(12.5);
  });

  it('handles a single auction day', () => {
    const c = latestComparison([rec({})]);
    expect(c?.previous).toBeNull();
    expect(c?.changePct).toBeNull();
  });
});

describe('monthlyByYear', () => {
  it('leaves months without auctions empty', () => {
    const row = monthlyByYear([rec({ date: '2026-03-10', avg: 2600 })]).get(2026);
    expect(row?.[2]).toBe(2600);
    expect(row?.[0]).toBeNull();
  });
});

describe('weekSummary', () => {
  // Fictional series: one auction a day in March, average rising ₹10 a day.
  const series = Array.from({ length: 30 }, (_, i) =>
    rec({ id: String(i), date: `2026-03-${String(i + 1).padStart(2, '0')}`, avg: 2000 + i * 10, max: 2500 + i * 10, min: 1500, arrived: 1000, sold: 900 }),
  );

  it('compares the last 7 days with the 7 days before', () => {
    const s = weekSummary(series);
    expect(s?.latestDate).toBe('2026-03-30');
    expect(s?.thisWeek).toMatchObject({ from: '2026-03-24', to: '2026-03-30', days: 7, avg: 2260 });
    expect(s?.lastWeek).toMatchObject({ from: '2026-03-17', to: '2026-03-23', days: 7, avg: 2190 });
    expect(s?.change).toBe(70);
    expect(s?.arrivalsChangePct).toBe(0);
  });

  it('counts daily moves and finds the week high and low', () => {
    const s = weekSummary(series);
    expect([s?.upDays, s?.downDays, s?.flatDays]).toEqual([7, 0, 0]);
    expect(s?.high).toEqual({ date: '2026-03-30', avg: 2290 });
    expect(s?.low).toEqual({ date: '2026-03-24', avg: 2230 });
  });

  it('lists each auction day this week with its move', () => {
    const s = weekSummary(series);
    expect(s?.weekDays).toHaveLength(7);
    expect(s?.weekDays[0]).toMatchObject({ date: '2026-03-24', avg: 2230 });
    expect(s?.weekDays[0]?.pct).toBeCloseTo((10 / 2220) * 100);
  });

  it('places the latest price within its ranges', () => {
    const s = weekSummary(series);
    expect(s?.range7?.position).toBe('near the top');
    expect(s?.range30).toMatchObject({ min: 2000, max: 2290, ratio: 1 });
  });

  it('leaves comparisons empty when there is no earlier data', () => {
    const s = weekSummary(series.slice(-3));
    expect(s?.lastWeek).toBeNull();
    expect(s?.changePct).toBeNull();
    expect(s?.lastYear).toBeNull();
    expect(s?.volatility).toBeNull();
  });

  it('finds the same week last year', () => {
    const lastYear = rec({ id: 'x', date: '2025-03-28', avg: 1130, sold: 900 });
    const s = weekSummary([lastYear, ...series]);
    expect(s?.lastYear).toMatchObject({ from: '2025-03-25', to: '2025-03-31', avg: 1130, diffPct: 100 });
  });
});

describe('summary labels', () => {
  it.each([
    [10, 'near the top'],
    [7, 'in the upper half'],
    [4, 'in the lower half'],
    [1, 'near the bottom'],
  ])('value %d in 0–10 is %s', (v, label) => {
    expect(rangePosition(v, 0, 10).position).toBe(label);
  });

  it('reports a flat range', () => {
    expect(rangePosition(5, 5, 5).position).toBe('flat');
  });

  it('labels volatility against the typical move', () => {
    expect(volatilityLabel(0.5, 1)).toBe('calm');
    expect(volatilityLabel(1, 1)).toBe('normal');
    expect(volatilityLabel(2, 1)).toBe('unusually volatile');
  });
});

describe('auctioneerLatest', () => {
  it('compares each auctioneer with their own previous auction, latest first', () => {
    const list = auctioneerLatest([
      rec({ auctioneer: 'B', date: '2026-01-01', avg: 2000 }),
      rec({ auctioneer: 'B', date: '2026-01-08', avg: 2200 }),
      rec({ auctioneer: 'A', date: '2026-01-09', avg: 2500 }),
      rec({ auctioneer: 'C', date: '2025-06-01', avg: 1500 }),
    ]);
    expect(list.map((l) => l.auctioneer)).toEqual(['A', 'B', 'C']);
    expect(list[1]).toMatchObject({ avg: 2200, previousAvg: 2000, changePct: 10, active: true });
    expect(list[0]?.changePct).toBeNull();
    expect(list[2]?.active).toBe(false);
  });
});

describe('previousSessionAvg', () => {
  it("links each result to the same auctioneer's previous auction", () => {
    const prev = previousSessionAvg([
      rec({ id: '3', auctioneer: 'A', date: '2026-01-09', avg: 2600 }),
      rec({ id: '1', auctioneer: 'A', date: '2026-01-02', avg: 2500 }),
      rec({ id: '2', auctioneer: 'B', date: '2026-01-05', avg: 2400 }),
    ]);
    expect(prev.get('3')).toBe(2500);
    expect(prev.get('1')).toBeNull();
    expect(prev.get('2')).toBeNull();
  });
});

describe('format', () => {
  it('names the weekday', () => {
    expect(formatWeekday('2026-11-28')).toBe('Saturday');
  });

  it('formats in Indian style', () => {
    expect(formatPrice(105313.2)).toBe('₹1,05,313.20');
    expect(formatDate('2026-11-28')).toBe('28-11-2026');
    expect(formatPercent(-1.234)).toBe('−1.23%');
  });

  it('shows missing values as unavailable', () => {
    expect(formatPrice(null)).toBe('Unavailable');
  });
});
