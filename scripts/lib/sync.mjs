// Sync logic shared by the command-line script (scripts/fetch-prices.mjs), the
// production server and the dev server's "Check now" endpoint.
//
// 1. Quick check: read the small "Daily Price" page (~125 KB), which lists the latest results.
//    If every row there is already stored, stop: only status.json is updated.
// 2. Full fetch: otherwise, or at least once every FULL_REFRESH_HOURS, download the archive
//    page (~1.5 MB) that embeds every result with its source ID, and merge it.
// On any failure the stored data is left untouched (NFR-002) and the failure is recorded.

import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { extractDataset, hasUnseenRows, markDuplicates, mergeRecords, normalizeRow, parseLatestTable, STATUS, updateFirstSeen } from './normalize.mjs';

export const SOURCE = Object.freeze({
  name: 'Spices Board India',
  page: 'Daily Price – Small Cardamom (auction-wise)',
  url: 'https://www.indianspices.com/marketing/price/domestic/daily-price-small.html',
});
const LATEST_URL = 'https://www.indianspices.com/marketing/price/domestic/daily-price.html';

const COLUMNS = ['id', 'date', 'auctioneer', 'lots', 'arrived', 'sold', 'max', 'min', 'avg', 'status', 'issues'];
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;
const MAX_LOG_ENTRIES = 200;
/** Download the full archive at least this often, to pick up corrections to older rows. */
const FULL_REFRESH_HOURS = 20;
/** Refuse to publish if the source suddenly returns far fewer rows than we hold. */
const MIN_ROW_RATIO = 0.95;

async function fetchWithRetry(url, log) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'cardamom-price-tracker/0.3', Accept: 'text/html' },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from source`);
      return await res.text();
    } catch (err) {
      lastError = err;
      if (attempt < MAX_ATTEMPTS) {
        const waitMs = 5_000 * attempt;
        log.warn(`Attempt ${attempt} failed (${err.message}); retrying in ${waitMs / 1000}s`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
  }
  throw lastError;
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

/** Windows refuses to replace a file another process has open; these errors are worth retrying. */
const RETRYABLE_RENAME = new Set(['EPERM', 'EBUSY', 'EACCES']);
const RENAME_ATTEMPTS = 8;

/**
 * Write via a temp file and rename, so readers never see a half-written file.
 * If the rename keeps failing because another process holds the file open (Windows),
 * fall back to copying over it in place; the app retries any read that fails mid-write.
 */
async function writeJsonAtomic(file, data, log) {
  const tmp = `${file}.tmp`;
  await writeFile(tmp, JSON.stringify(data), 'utf8');
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await rename(tmp, file);
        return;
      } catch (err) {
        if (!RETRYABLE_RENAME.has(err.code)) throw err;
        if (attempt >= RENAME_ATTEMPTS) {
          log.warn(`${path.basename(file)} is held open by another process; writing it in place instead.`);
          await copyFile(tmp, file);
          return;
        }
        await new Promise((r) => setTimeout(r, 150 * attempt));
      }
    }
  } finally {
    await rm(tmp, { force: true });
  }
}

function decodeStored(stored) {
  if (!stored?.rows) return [];
  return stored.rows.map((row) => {
    const r = Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]));
    r.auctioneer = stored.auctioneers[r.auctioneer];
    r.issues = r.issues ?? [];
    return r;
  });
}

function encode(records) {
  const auctioneers = [...new Set(records.map((r) => r.auctioneer))].sort((a, b) => a.localeCompare(b));
  const index = new Map(auctioneers.map((a, i) => [a, i]));
  const rows = records.map((r) => {
    const row = [r.id, r.date, index.get(r.auctioneer), r.lots, r.arrived, r.sold, r.max, r.min, r.avg, r.status];
    if (r.issues.length > 0) row.push(r.issues);
    return row;
  });
  return { auctioneers, rows };
}

function countByStatus(records) {
  const counts = { total: records.length };
  for (const s of Object.values(STATUS)) counts[s] = 0;
  for (const r of records) counts[r.status]++;
  return counts;
}

function hoursSince(iso) {
  const t = Date.parse(iso ?? '');
  return Number.isNaN(t) ? Infinity : (Date.now() - t) / 3_600_000;
}

class Sync {
  constructor(options) {
    this.opts = options;
    this.log = options.log;
    this.files = {
      data: path.join(options.dataDir, 'auctions.json'),
      log: path.join(options.dataDir, 'sync-log.json'),
      status: path.join(options.dataDir, 'status.json'),
    };
    this.startedAt = new Date().toISOString();
  }

  async load() {
    await mkdir(this.opts.dataDir, { recursive: true });
    this.stored = await readJson(this.files.data, null);
    this.existing = decodeStored(this.stored);
    this.status = await readJson(this.files.status, {});
  }

  async write(file, data) {
    if (!this.opts.dryRun) await writeJsonAtomic(file, data, this.log);
  }

  async appendLog(entry) {
    const log = await readJson(this.files.log, { entries: [] });
    log.entries = [{ ...entry, trigger: this.opts.trigger }, ...log.entries].slice(0, MAX_LOG_ENTRIES);
    await this.write(this.files.log, log);
  }

  async writeStatus(patch) {
    this.status = { ...this.status, checkedAt: this.startedAt, trigger: this.opts.trigger, ...patch };
    await this.write(this.files.status, this.status);
  }

  /** Returns true if the latest-price page shows nothing new. Throws if the page can't be read. */
  async quickCheckUnchanged() {
    const rows = parseLatestTable(await fetchWithRetry(LATEST_URL, this.log));
    return !hasUnseenRows(rows, this.existing);
  }

  async fullFetch(reason) {
    const raw = extractDataset(await fetchWithRetry(SOURCE.url, this.log));
    if (this.existing.length > 0 && raw.length < this.existing.length * MIN_ROW_RATIO) {
      throw new Error(`Source returned ${raw.length} rows but ${this.existing.length} are stored; not publishing a partial dataset.`);
    }

    const incoming = markDuplicates(raw.map(normalizeRow));
    const { records, added, updated, retained } = mergeRecords(this.existing, incoming);
    const counts = countByStatus(records);
    const latestDate = records.find((r) => r.status === STATUS.OK || r.status === STATUS.CLEANED)?.date ?? null;
    const changed = added > 0 || updated > 0 || !this.stored;
    const lastChangedAt = changed ? this.startedAt : (this.stored.lastChangedAt ?? this.startedAt);

    if (changed) {
      await this.write(this.files.data, {
        schemaVersion: 1,
        source: SOURCE,
        fetchedAt: this.startedAt,
        lastChangedAt,
        latestAuctionDate: latestDate,
        counts,
        columns: COLUMNS,
        ...encode(records),
        // When this app first found each recent result (the source gives no auction time).
        seenAt: updateFirstSeen(this.stored?.seenAt, this.existing, records, this.startedAt),
      });
    }
    await this.appendLog({ at: this.startedAt, status: 'success', reason, sourceRows: raw.length, added, updated, retained, ...counts, latestAuctionDate: latestDate });
    await this.writeStatus({
      result: changed ? 'updated' : 'unchanged',
      mode: 'full',
      lastFullFetchAt: this.startedAt,
      lastChangedAt,
      latestAuctionDate: latestDate,
      consecutiveFailures: 0,
      error: undefined,
    });
    return { rows: raw.length, added, updated, counts, latestDate, changed };
  }

  async run() {
    await this.load();
    let reason = 'requested';
    if (!this.opts.full) {
      if (this.existing.length === 0) reason = 'no stored data';
      else if (hoursSince(this.status.lastFullFetchAt) >= FULL_REFRESH_HOURS) reason = 'daily full refresh';
      else {
        try {
          if (await this.quickCheckUnchanged()) {
            await this.writeStatus({ result: 'unchanged', mode: 'quick', consecutiveFailures: 0, error: undefined });
            return { ok: true, at: this.startedAt, mode: 'quick', result: 'unchanged', added: 0, updated: 0, latestAuctionDate: this.status.latestAuctionDate ?? null };
          }
          reason = 'new results on latest-price page';
        } catch (err) {
          this.log.warn(`Quick check failed (${err.message}); falling back to a full fetch.`);
          reason = 'quick check failed';
        }
      }
    }

    const r = await this.fullFetch(reason);
    return {
      ok: true,
      at: this.startedAt,
      mode: 'full',
      reason,
      result: r.changed ? 'updated' : 'unchanged',
      added: r.added,
      updated: r.updated,
      sourceRows: r.rows,
      invalid: r.counts.invalid,
      duplicate: r.counts.duplicate,
      latestAuctionDate: r.latestDate,
    };
  }

  async fail(err) {
    const message = String(err?.message ?? err);
    await this.appendLog({ at: this.startedAt, status: 'failed', error: message });
    await this.writeStatus({ result: 'failed', error: message, consecutiveFailures: (this.status?.consecutiveFailures ?? 0) + 1 });
    return { ok: false, at: this.startedAt, mode: null, result: 'failed', added: 0, updated: 0, error: message };
  }
}

/**
 * Run one sync. Never throws for source or parsing problems: those are recorded in
 * status.json / sync-log.json and returned as `{ ok: false, error }`.
 * @param {{ dataDir: string, full?: boolean, dryRun?: boolean, trigger?: 'cli' | 'manual' | 'auto', log?: Pick<Console, 'warn'> }} options
 */
export async function runSync(options) {
  const sync = new Sync({ full: false, dryRun: false, trigger: 'cli', log: console, ...options });
  try {
    return await sync.run();
  } catch (err) {
    if (sync.status) return sync.fail(err);
    throw err; // couldn't even read the data folder
  }
}
