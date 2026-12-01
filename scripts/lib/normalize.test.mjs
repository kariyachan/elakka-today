import { describe, expect, it } from 'vitest';
import {
  extractDataset,
  hasUnseenRows,
  markDuplicates,
  mergeRecords,
  normalizeRow,
  parseLatestTable,
  parseNumber,
  parseSourceDate,
  STATUS,
  updateFirstSeen,
} from './normalize.mjs';

// Fictional rows shaped like the source data.
const base = {
  id: '101',
  auctioneer: 'Sample Auctioneer Pvt Ltd',
  auction_date: '2026-01-10',
  no_of_lots: '200',
  total_qty_arrived: '50000.5',
  qty_sold: '48000.0',
  maxprice: '3000.00',
  minprice: '2000.00',
  avgprice: '2500.00',
};

describe('parseNumber', () => {
  it.each([
    ['2500.00', 2500, false],
    ['1,05,313.2', 105313.2, true],
    ['44,677.7 ', 44677.7, true],
    ['3169.59.00', 3169.59, true],
    ['3666..00', 3666, true],
    ['4111\t.00', 4111, true],
    ['589.00..', 589, true],
    ['70,218.', 70218, true],
  ])('parses %j', (raw, value, cleaned) => {
    expect(parseNumber(raw)).toEqual({ value, cleaned });
  });

  it('returns null for blank or missing values', () => {
    expect(parseNumber('').value).toBeNull();
    expect(parseNumber(null).value).toBeNull();
  });

  it('returns null for text it cannot read', () => {
    expect(parseNumber('n/a')).toEqual({ value: null, cleaned: true });
  });
});

describe('normalizeRow', () => {
  it('accepts a clean row', () => {
    const r = normalizeRow(base);
    expect(r.status).toBe(STATUS.OK);
    expect(r.avg).toBe(2500);
    expect(r.issues).toEqual([]);
  });

  it('treats a zero minimum price as unavailable, not ₹0', () => {
    const r = normalizeRow({ ...base, minprice: '0' });
    expect(r.min).toBeNull();
    expect(r.status).toBe(STATUS.CLEANED);
  });

  it('rejects rows without an average price', () => {
    expect(normalizeRow({ ...base, avgprice: '' }).status).toBe(STATUS.INVALID);
  });

  it('rejects rows whose average is above the maximum', () => {
    expect(normalizeRow({ ...base, avgprice: '3100' }).status).toBe(STATUS.INVALID);
  });

  it('collapses spacing in auctioneer names', () => {
    expect(normalizeRow({ ...base, auctioneer: '  Sample   Auctioneer Pvt Ltd ' }).auctioneer).toBe('Sample Auctioneer Pvt Ltd');
  });
});

describe('markDuplicates', () => {
  it('keeps the lowest id and flags identical repeats', () => {
    const rows = markDuplicates([normalizeRow({ ...base, id: '102' }), normalizeRow(base)]);
    expect(rows.find((r) => r.id === '101').status).toBe(STATUS.OK);
    expect(rows.find((r) => r.id === '102').status).toBe(STATUS.DUPLICATE);
  });

  it('keeps same-day sessions with different figures', () => {
    const rows = markDuplicates([normalizeRow(base), normalizeRow({ ...base, id: '102', no_of_lots: '50' })]);
    expect(rows.every((r) => r.status === STATUS.OK)).toBe(true);
  });
});

describe('mergeRecords', () => {
  it('adds new ids, updates corrected ones and keeps rows the source dropped', () => {
    const existing = [normalizeRow(base), normalizeRow({ ...base, id: '100' })];
    const incoming = [normalizeRow({ ...base, avgprice: '2550' }), normalizeRow({ ...base, id: '103', auction_date: '2026-01-11' })];
    const { records, added, updated, retained } = mergeRecords(existing, incoming);
    expect({ added, updated, retained }).toEqual({ added: 1, updated: 1, retained: 1 });
    expect(records).toHaveLength(3);
    expect(records.find((r) => r.id === '101').avg).toBe(2550);
    expect(records[0].id).toBe('103');
  });
});

describe('extractDataset', () => {
  it('reads the embedded array', () => {
    const html = `<script>var auction_array1 = [${JSON.stringify(base)}];\nconsole.log(1);</script>`;
    expect(extractDataset(html)).toHaveLength(1);
  });

  it('fails clearly when the page layout changes', () => {
    expect(() => extractDataset('<html></html>')).toThrow(/layout may have changed/);
  });
});

describe('latest-price page', () => {
  // Fictional page fragment shaped like the source's daily-price table.
  const page = `
    <h2>Daily Auction Price of Small Cardamom</h2>
    <table>
      <tr><td>Sno</td><td>Date of Auction</td><td>Auctioneer</td><td>No.of Lots</td><td>Total Qty Arrived (Kgs)</td>
          <td>Qty Sold (Kgs)</td><td>MaxPrice (Rs./Kg)</td><td>MinPrice (Rs./Kg)</td><td>Avg.Price (Rs./Kg)</td></tr>
      <tr><td align="center">1</td><td>10-Jan-2026</td><td>Sample Auctioneer Pvt Ltd </td><td>200</td><td>50000.5</td>
          <td>48000.0</td><td>3000.00</td><td>2000.00</td><td>2500.00</td></tr>
    </table>
    <table><tr><td>unrelated</td></tr></table>`;

  it('parses source dates', () => {
    expect(parseSourceDate('28-Nov-2026')).toBe('2026-11-28');
    expect(parseSourceDate('5-Jan-2026')).toBe('2026-01-05');
    expect(parseSourceDate('2026-11-28')).toBeNull();
  });

  it('reads the latest rows', () => {
    const rows = parseLatestTable(page);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ auction_date: '2026-01-10', auctioneer: 'Sample Auctioneer Pvt Ltd', avgprice: '2500.00' });
  });

  it('fails clearly when the table is missing', () => {
    expect(() => parseLatestTable('<html></html>')).toThrow(/layout may have changed/);
  });

  it('detects whether the latest rows are already stored', () => {
    const rows = parseLatestTable(page);
    expect(hasUnseenRows(rows, [normalizeRow(base)])).toBe(false);
    expect(hasUnseenRows(rows, [normalizeRow({ ...base, avgprice: '2400' })])).toBe(true);
    expect(hasUnseenRows(rows, [])).toBe(true);
  });
});

describe('updateFirstSeen', () => {
  const at = '2026-11-30T09:10:00.000Z';
  const rec = (id, date) => ({ id, date });

  it('stamps only results that are new in this fetch, and keeps earlier times', () => {
    const existing = [rec('1', '2026-11-30')];
    const records = [rec('2', '2026-11-30'), rec('1', '2026-11-30')];
    expect(updateFirstSeen({ 1: '2026-11-30T05:00:00.000Z' }, existing, records, at)).toEqual({ 1: '2026-11-30T05:00:00.000Z', 2: at });
    expect(updateFirstSeen(undefined, existing, records, at)).toEqual({ 2: at });
  });

  it('gives no time to anything in the very first import', () => {
    expect(updateFirstSeen(undefined, [], [rec('1', '2026-11-30')], at)).toEqual({});
  });

  it('drops times for results long before the latest auction', () => {
    const previous = { old: '2026-01-01T05:00:00.000Z', recent: '2026-11-01T05:00:00.000Z' };
    const records = [rec('recent', '2026-11-01'), rec('old', '2026-01-01')];
    expect(updateFirstSeen(previous, records, records, at)).toEqual({ recent: '2026-11-01T05:00:00.000Z' });
  });
});
