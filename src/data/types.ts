export type RecordStatus = 'ok' | 'cleaned' | 'invalid' | 'duplicate';

/** One auctioneer's published result for one auction session. Prices in ₹/kg, quantities in kg. */
export interface AuctionRecord {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  auctioneer: string;
  lots: number | null;
  arrived: number | null;
  sold: number | null;
  max: number | null;
  min: number | null;
  avg: number | null;
  status: RecordStatus;
  issues: string[];
  /** When this app first found the result (ISO). The source publishes no auction time. */
  seenAt?: string;
}

export interface SourceInfo {
  name: string;
  page: string;
  url: string;
}

export interface StatusCounts {
  total: number;
  ok: number;
  cleaned: number;
  invalid: number;
  duplicate: number;
}

/** Shape of public/data/auctions.json written by scripts/fetch-prices.mjs */
export interface AuctionFile {
  schemaVersion: number;
  source: SourceInfo;
  fetchedAt: string;
  lastChangedAt: string;
  latestAuctionDate: string | null;
  counts: StatusCounts;
  columns: string[];
  auctioneers: string[];
  /** When this app first found each recent result, by id (see scripts/lib/normalize.mjs). */
  seenAt?: Record<string, string>;
  rows: Array<[string, string, number, number | null, number | null, number | null, number | null, number | null, number | null, RecordStatus, string[]?]>;
}

export interface SyncLogEntry {
  at: string;
  status: 'success' | 'failed';
  /** Why a full download ran, e.g. new results spotted by the quick check */
  reason?: string;
  error?: string;
  sourceRows?: number;
  added?: number;
  updated?: number;
  retained?: number;
  invalid?: number;
  duplicate?: number;
  latestAuctionDate?: string | null;
}

/** Shape of public/data/status.json, rewritten on every check. */
export interface SyncStatus {
  checkedAt: string;
  result: 'updated' | 'unchanged' | 'failed';
  mode?: 'quick' | 'full';
  lastFullFetchAt?: string;
  lastChangedAt?: string;
  latestAuctionDate?: string | null;
  consecutiveFailures?: number;
  error?: string;
}

export interface AuctionData {
  source: SourceInfo;
  fetchedAt: string;
  lastChangedAt: string;
  counts: StatusCounts;
  auctioneers: string[];
  /** All records, newest first, including excluded ones. */
  all: AuctionRecord[];
  /** Records that passed validation; the only ones used in figures (BR-005). */
  valid: AuctionRecord[];
  syncLog: SyncLogEntry[];
  /** Latest check status; null if the status file is missing. */
  status: SyncStatus | null;
}
