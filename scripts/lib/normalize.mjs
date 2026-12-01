// Pure functions that turn raw Spices Board rows into validated records.
// Kept free of I/O so they can be unit-tested.

export const STATUS = Object.freeze({
  OK: 'ok',
  CLEANED: 'cleaned',
  INVALID: 'invalid',
  DUPLICATE: 'duplicate',
});

const NUMERIC_FIELDS = ['no_of_lots', 'total_qty_arrived', 'qty_sold', 'maxprice', 'minprice', 'avgprice'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PLAIN_NUMBER = /^\d+(\.\d+)?$/;

/**
 * Parse a numeric value as published by the source.
 * Handles Indian digit grouping ("1,05,313.2"), stray whitespace/tabs and
 * malformed decimals ("3169.59.00", "3666..00", "589.00..").
 * @param {unknown} raw
 * @returns {{ value: number | null, cleaned: boolean }}
 */
export function parseNumber(raw) {
  if (raw === null || raw === undefined) return { value: null, cleaned: false };
  const original = String(raw);
  let s = original.replace(/[\s,]/g, '').replace(/\.{2,}/g, '.').replace(/\.$/, '');
  if (s === '') return { value: null, cleaned: false };
  const parts = s.split('.');
  if (parts.length > 2) s = `${parts[0]}.${parts[1]}`;
  if (!PLAIN_NUMBER.test(s)) return { value: null, cleaned: true };
  return { value: Number(s), cleaned: s !== original };
}

/** Collapse internal whitespace so the same auctioneer is not split by spacing. */
export function normalizeName(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Normalise and validate one source row.
 * Zero or blank prices are treated as unavailable (BR-007), never as ₹0.
 * @param {Record<string, unknown>} raw
 */
export function normalizeRow(raw) {
  const issues = [];
  const parsed = {};
  let cleaned = false;

  for (const field of NUMERIC_FIELDS) {
    const { value, cleaned: wasCleaned } = parseNumber(raw[field]);
    if (wasCleaned) cleaned = true;
    if (wasCleaned && value === null) issues.push(`${field}: unreadable value "${String(raw[field])}"`);
    parsed[field] = value;
  }

  for (const field of ['maxprice', 'minprice', 'avgprice']) {
    if (parsed[field] === 0) {
      parsed[field] = null;
      issues.push(`${field}: 0 in source, shown as unavailable`);
    } else if (parsed[field] === null && !issues.some((i) => i.startsWith(field))) {
      issues.push(`${field}: missing in source`);
    }
  }

  const id = String(raw.id ?? '').trim();
  const date = String(raw.auction_date ?? '').trim();
  const auctioneer = normalizeName(raw.auctioneer);

  const record = {
    id,
    date,
    auctioneer,
    lots: parsed.no_of_lots,
    arrived: parsed.total_qty_arrived,
    sold: parsed.qty_sold,
    max: parsed.maxprice,
    min: parsed.minprice,
    avg: parsed.avgprice,
  };

  const invalidReasons = validate(record);
  issues.push(...invalidReasons);

  let status = STATUS.OK;
  if (invalidReasons.length > 0) status = STATUS.INVALID;
  else if (cleaned || issues.length > 0) status = STATUS.CLEANED;

  return { ...record, status, issues };
}

/** Rules a record must pass to be used in published figures (BR-005). */
function validate(r) {
  const reasons = [];
  if (!/^\d+$/.test(r.id)) reasons.push('missing source id');
  if (!ISO_DATE.test(r.date)) reasons.push('invalid auction date');
  if (!r.auctioneer) reasons.push('missing auctioneer');
  if (r.avg === null) reasons.push('no average price');
  if (r.sold === null || r.sold <= 0) reasons.push('no quantity sold');
  if (r.avg !== null && r.max !== null && r.avg > r.max) reasons.push('average above maximum');
  if (r.avg !== null && r.min !== null && r.min > r.avg) reasons.push('minimum above average');
  if (r.sold !== null && r.arrived !== null && r.sold > r.arrived * 1.001) reasons.push('sold exceeds arrived');
  return reasons;
}

/**
 * Mark rows that repeat another row's date, auctioneer and figures under a
 * different source id. The lowest id is kept; the rest become duplicates.
 * Rows sharing a date and auctioneer but with different figures are kept,
 * as they can be separate sessions.
 * @param {ReturnType<typeof normalizeRow>[]} records
 */
export function markDuplicates(records) {
  const seen = new Map();
  const sorted = [...records].sort((a, b) => Number(a.id) - Number(b.id));
  for (const r of sorted) {
    if (r.status === STATUS.INVALID) continue;
    const key = [r.date, r.auctioneer.toUpperCase(), r.lots, r.arrived, r.sold, r.max, r.min, r.avg].join('|');
    const firstId = seen.get(key);
    if (firstId === undefined) {
      seen.set(key, r.id);
    } else {
      r.status = STATUS.DUPLICATE;
      r.issues = [...r.issues, `duplicate of source record ${firstId}`];
    }
  }
  return records;
}

/**
 * Pull the embedded JSON dataset out of the source page HTML.
 * @param {string} html
 * @returns {Record<string, unknown>[]}
 */
export function extractDataset(html) {
  const match = /auction_array1\s*=\s*(\[[\s\S]*?\]);/.exec(html);
  if (!match) throw new Error('Dataset not found in source page; the page layout may have changed.');
  const data = JSON.parse(match[1]);
  if (!Array.isArray(data)) throw new Error('Embedded dataset is not an array.');
  return data;
}

const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

/** "28-Nov-2026" → "2026-11-28"; null if not in that format. */
export function parseSourceDate(raw) {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(raw ?? '').trim());
  const month = m ? MONTHS[m[2].toLowerCase()] : undefined;
  if (!m || !month) return null;
  return `${m[3]}-${month}-${m[1].padStart(2, '0')}`;
}

function stripTags(s) {
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Read the "Daily Auction Price of Small Cardamom" table from the small daily-price page.
 * It lists only the latest results, which makes it a cheap way to detect new ones.
 * Returns rows in the same shape as the archive's embedded JSON (without ids).
 * @param {string} html
 */
export function parseLatestTable(html) {
  const start = html.indexOf('Daily Auction Price of Small Cardamom');
  if (start < 0) throw new Error('Latest-price table not found; the page layout may have changed.');
  const end = html.indexOf('</table>', start);
  const section = html.slice(start, end < 0 ? undefined : end);
  const rows = [];
  for (const tr of section.split(/<tr[^>]*>/i).slice(1)) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => stripTags(m[1] ?? ''));
    if (cells.length < 9) continue;
    const date = parseSourceDate(cells[1]);
    if (!date) continue; // header row
    rows.push({
      auction_date: date,
      auctioneer: cells[2],
      no_of_lots: cells[3],
      total_qty_arrived: cells[4],
      qty_sold: cells[5],
      maxprice: cells[6],
      minprice: cells[7],
      avgprice: cells[8],
    });
  }
  if (rows.length === 0) throw new Error('Latest-price table had no readable rows; the page layout may have changed.');
  return rows;
}

/**
 * True if any row on the latest-price page is not already stored with the same figures.
 * Matches on date + auctioneer (case-insensitive) + lots + sold + average price.
 */
export function hasUnseenRows(latestRows, records) {
  const key = (date, auctioneer, lots, sold, avg) => [date, normalizeName(auctioneer).toUpperCase(), lots, sold, avg].join('|');
  const stored = new Set(records.map((r) => key(r.date, r.auctioneer, r.lots, r.sold, r.avg)));
  return latestRows.some((raw) => {
    const r = normalizeRow({ ...raw, id: '0' });
    return !stored.has(key(r.date, r.auctioneer, r.lots, r.sold, r.avg));
  });
}

/**
 * Merge freshly fetched records into the stored set by source id (BR-006).
 * Records no longer in the source are retained (BR-004).
 */
export function mergeRecords(existing, incoming) {
  const byId = new Map(existing.map((r) => [r.id, r]));
  let added = 0;
  let updated = 0;
  const incomingIds = new Set();
  for (const r of incoming) {
    incomingIds.add(r.id);
    const prev = byId.get(r.id);
    if (!prev) added++;
    else if (fingerprint(prev) !== fingerprint(r)) updated++;
    byId.set(r.id, r);
  }
  const retained = existing.filter((r) => !incomingIds.has(r.id)).length;
  const records = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id));
  return { records, added, updated, retained };
}

/** How long first-seen times are kept, in days before the latest auction. */
export const FIRST_SEEN_KEEP_DAYS = 120;

/**
 * When this app first found each result, by source id. The source publishes only the
 * auction date, so this is the closest honest time we have; it is accurate to within the
 * check interval. Results present before tracking began (or in the very first import) get
 * no time. Old entries are dropped to keep the file small.
 * @param {Record<string, string> | undefined} previous stored times
 * @param {Array<{ id: string }>} existing records before this fetch
 * @param {Array<{ id: string, date: string }>} records records after merging, newest first
 * @param {string} at ISO time of this fetch
 */
export function updateFirstSeen(previous, existing, records, at) {
  const latest = records[0]?.date;
  if (!latest) return {};
  const cutoff = new Date(`${latest}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - FIRST_SEEN_KEEP_DAYS);
  const keepFrom = cutoff.toISOString().slice(0, 10);
  const known = new Set(existing.map((r) => r.id));
  const out = {};
  for (const r of records) {
    if (r.date < keepFrom) continue;
    const time = previous?.[r.id] ?? (existing.length > 0 && !known.has(r.id) ? at : undefined);
    if (time) out[r.id] = time;
  }
  return out;
}

function fingerprint(r) {
  return [r.date, r.auctioneer, r.lots, r.arrived, r.sold, r.max, r.min, r.avg, r.status].join('|');
}
