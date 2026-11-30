import type { AuctionRecord } from '../data/types';
import { t } from '../i18n';
import { formatDate, monthName } from './format';

export type Period = 'day' | 'week' | 'month' | 'quarter' | 'year';

export interface Totals {
  sessions: number;
  lots: number;
  arrived: number;
  sold: number;
  /** Volume-weighted average price: Σ(avg × sold) / Σ sold */
  avg: number | null;
  min: number | null;
  max: number | null;
}

export interface Aggregate extends Totals {
  key: string;
  label: string;
  /** First and last auction dates in this group */
  start: string;
  end: string;
}

function sum(values: Array<number | null>): number {
  let total = 0;
  for (const v of values) if (v !== null) total += v;
  return total;
}

function extreme(values: Array<number | null>, pick: (a: number, b: number) => number): number | null {
  let result: number | null = null;
  for (const v of values) if (v !== null) result = result === null ? v : pick(result, v);
  return result;
}

export function totals(records: readonly AuctionRecord[]): Totals {
  let weighted = 0;
  let weight = 0;
  for (const r of records) {
    if (r.avg !== null && r.sold !== null && r.sold > 0) {
      weighted += r.avg * r.sold;
      weight += r.sold;
    }
  }
  return {
    sessions: records.length,
    lots: sum(records.map((r) => r.lots)),
    arrived: sum(records.map((r) => r.arrived)),
    sold: sum(records.map((r) => r.sold)),
    avg: weight > 0 ? weighted / weight : null,
    min: extreme(records.map((r) => r.min), Math.min),
    max: extreme(records.map((r) => r.max), Math.max),
  };
}

/** Monday of the ISO week containing the date, as YYYY-MM-DD. */
export function weekStart(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

export function periodKey(iso: string, period: Period): string {
  switch (period) {
    case 'day':
      return iso;
    case 'week':
      return weekStart(iso);
    case 'month':
      return iso.slice(0, 7);
    case 'quarter':
      return `${iso.slice(0, 4)}-Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
    case 'year':
      return iso.slice(0, 4);
  }
}

export function periodLabel(key: string, period: Period): string {
  switch (period) {
    case 'day':
      return formatDate(key);
    case 'week':
      return t('period.weekOf', { date: formatDate(key) });
    case 'month':
      return `${monthName(Number(key.slice(5, 7)))} ${key.slice(0, 4)}`;
    case 'quarter':
      return t('period.quarterLabel', { q: key.slice(6), year: key.slice(0, 4) });
    case 'year':
      return key;
  }
}

export function groupBy<T>(items: readonly T[], keyFn: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

/** Aggregates in ascending date order. */
export function aggregateByPeriod(records: readonly AuctionRecord[], period: Period): Aggregate[] {
  const groups = groupBy(records, (r) => periodKey(r.date, period));
  return [...groups.entries()]
    .map(([key, list]) => {
      const dates = list.map((r) => r.date).sort((a, b) => a.localeCompare(b));
      return { key, label: periodLabel(key, period), start: dates[0] ?? key, end: dates.at(-1) ?? key, ...totals(list) };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}

export function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

export interface LatestComparison {
  latest: Aggregate;
  previous: Aggregate | null;
  change: number | null;
  changePct: number | null;
}

/** Latest auction day against the previous auction day (BR-003). */
export function latestComparison(records: readonly AuctionRecord[]): LatestComparison | null {
  const days = aggregateByPeriod(records, 'day');
  const latest = days.at(-1);
  if (!latest) return null;
  const previous = days.at(-2) ?? null;
  const change = latest.avg !== null && previous?.avg != null ? latest.avg - previous.avg : null;
  return { latest, previous, change, changePct: percentChange(latest.avg, previous?.avg ?? null) };
}

export interface AuctioneerSummary extends Totals {
  auctioneer: string;
  lastDate: string;
}

export function auctioneerSummaries(records: readonly AuctionRecord[]): AuctioneerSummary[] {
  return [...groupBy(records, (r) => r.auctioneer).entries()].map(([auctioneer, list]) => ({
    auctioneer,
    lastDate: list.reduce((acc, r) => (r.date > acc ? r.date : acc), ''),
    ...totals(list),
  }));
}

export interface RecordFilter {
  from?: string;
  to?: string;
  auctioneer?: string;
}

export function filterRecords(records: readonly AuctionRecord[], f: RecordFilter): AuctionRecord[] {
  return records.filter(
    (r) => (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && (!f.auctioneer || r.auctioneer === f.auctioneer),
  );
}

/** Monthly weighted average per year: { 2025: [jan..dec] } with null for months without auctions. */
export function monthlyByYear(records: readonly AuctionRecord[]): Map<number, Array<number | null>> {
  const result = new Map<number, Array<number | null>>();
  for (const m of aggregateByPeriod(records, 'month')) {
    const year = Number(m.key.slice(0, 4));
    const month = Number(m.key.slice(5, 7));
    const row = result.get(year) ?? new Array<number | null>(12).fill(null);
    row[month - 1] = m.avg;
    result.set(year, row);
  }
  return result;
}

/** ISO date n days before the given ISO date. */
export function daysBefore(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Weekly market summary. Descriptive facts only; no buy/sell/hold signals.
// ---------------------------------------------------------------------------

export type RangePosition = 'near the top' | 'in the upper half' | 'in the lower half' | 'near the bottom' | 'flat';
export type Volatility = 'calm' | 'normal' | 'unusually volatile';

export interface WindowStats {
  from: string;
  to: string;
  days: number;
  avg: number | null;
  arrived: number;
  sold: number;
}

export interface PriceRange {
  min: number;
  max: number;
  ratio: number | null;
  position: RangePosition;
}

export interface WeekSummary {
  latestDate: string;
  latestAvg: number | null;
  thisWeek: WindowStats;
  lastWeek: WindowStats | null;
  change: number | null;
  changePct: number | null;
  upDays: number;
  downDays: number;
  flatDays: number;
  high: { date: string; avg: number } | null;
  low: { date: string; avg: number } | null;
  range7: PriceRange | null;
  range30: PriceRange | null;
  volatility: { thisWeek: number; typical: number; label: Volatility } | null;
  arrivalsChangePct: number | null;
  lastYear: (WindowStats & { diffPct: number | null }) | null;
  /** Each auction day this week: daily weighted average and % move from the previous auction day. */
  weekDays: Array<{ date: string; avg: number | null; pct: number | null }>;
}

const WEEK_DAYS = 7;
/** 52 weeks, so last year's window falls on the same weekdays. */
const YEAR_OFFSET_DAYS = 364;
/** Daily moves smaller than this (in %) count as unchanged. */
const FLAT_PCT = 0.05;

function windowStats(records: readonly AuctionRecord[], from: string, to: string): WindowStats | null {
  const inWindow = records.filter((r) => r.date >= from && r.date <= to);
  if (inWindow.length === 0) return null;
  const t = totals(inWindow);
  return { from, to, days: new Set(inWindow.map((r) => r.date)).size, avg: t.avg, arrived: t.arrived, sold: t.sold };
}

export function rangePosition(value: number, min: number, max: number): { ratio: number | null; position: RangePosition } {
  if (max - min < 0.005) return { ratio: null, position: 'flat' };
  const ratio = (value - min) / (max - min);
  let position: RangePosition = 'in the lower half';
  if (ratio >= 0.8) position = 'near the top';
  else if (ratio >= 0.5) position = 'in the upper half';
  else if (ratio <= 0.2) position = 'near the bottom';
  return { ratio, position };
}

function rangeOf(days: readonly Aggregate[], from: string, latestAvg: number): PriceRange | null {
  const avgs: number[] = [];
  for (const d of days) if (d.key >= from && d.avg !== null) avgs.push(d.avg);
  if (avgs.length < 2) return null;
  const min = Math.min(...avgs);
  const max = Math.max(...avgs);
  return { min, max, ...rangePosition(latestAvg, min, max) };
}

function meanAbs(values: readonly number[]): number {
  return values.reduce((s, v) => s + Math.abs(v), 0) / values.length;
}

/** Compares this week's average daily move with the past year's. */
export function volatilityLabel(thisWeek: number, typical: number): Volatility {
  if (typical <= 0) return 'normal';
  const ratio = thisWeek / typical;
  if (ratio < 0.75) return 'calm';
  if (ratio > 1.5) return 'unusually volatile';
  return 'normal';
}

/** Percentage moves of the daily weighted average, each tagged with its auction date. */
function dailyMoves(days: readonly Aggregate[]): Array<{ date: string; pct: number }> {
  const moves: Array<{ date: string; pct: number }> = [];
  for (let i = 1; i < days.length; i++) {
    const day = days[i];
    const pct = percentChange(day?.avg ?? null, days[i - 1]?.avg ?? null);
    if (day && pct !== null) moves.push({ date: day.key, pct });
  }
  return moves;
}

/**
 * Summarise the 7 calendar days ending on the latest auction date, compared with
 * the 7 days before, the past 30 days, the past year's typical moves and the same
 * week last year.
 */
export function weekSummary(records: readonly AuctionRecord[]): WeekSummary | null {
  const days = aggregateByPeriod(records, 'day');
  const latest = days.at(-1);
  if (!latest) return null;
  const latestDate = latest.key;

  const weekFrom = daysBefore(latestDate, WEEK_DAYS - 1);
  const thisWeek = windowStats(records, weekFrom, latestDate);
  if (!thisWeek) return null;
  const lastWeek = windowStats(records, daysBefore(latestDate, 2 * WEEK_DAYS - 1), daysBefore(latestDate, WEEK_DAYS));

  const moves = dailyMoves(days);
  const weekMoves = moves.filter((m) => m.date >= weekFrom);
  const yearFrom = daysBefore(latestDate, 365);
  const yearMoves = moves.filter((m) => m.date >= yearFrom && m.date < weekFrom);
  const upDays = weekMoves.filter((m) => m.pct > FLAT_PCT).length;
  const downDays = weekMoves.filter((m) => m.pct < -FLAT_PCT).length;

  let high: WeekSummary['high'] = null;
  let low: WeekSummary['low'] = null;
  for (const d of days) {
    if (d.key < weekFrom || d.avg === null) continue;
    if (!high || d.avg > high.avg) high = { date: d.key, avg: d.avg };
    if (!low || d.avg < low.avg) low = { date: d.key, avg: d.avg };
  }

  let volatility: WeekSummary['volatility'] = null;
  if (weekMoves.length >= 2 && yearMoves.length >= 20) {
    const thisWeekMove = meanAbs(weekMoves.map((m) => m.pct));
    const typical = meanAbs(yearMoves.map((m) => m.pct));
    volatility = { thisWeek: thisWeekMove, typical, label: volatilityLabel(thisWeekMove, typical) };
  }

  const lyTo = daysBefore(latestDate, YEAR_OFFSET_DAYS);
  const ly = windowStats(records, daysBefore(lyTo, WEEK_DAYS - 1), lyTo);
  const latestAvg = latest.avg;

  return {
    latestDate,
    latestAvg,
    thisWeek,
    lastWeek,
    change: thisWeek.avg !== null && lastWeek?.avg != null ? thisWeek.avg - lastWeek.avg : null,
    changePct: percentChange(thisWeek.avg, lastWeek?.avg ?? null),
    upDays,
    downDays,
    flatDays: weekMoves.length - upDays - downDays,
    high,
    low,
    range7: latestAvg === null ? null : rangeOf(days, weekFrom, latestAvg),
    range30: latestAvg === null ? null : rangeOf(days, daysBefore(latestDate, 29), latestAvg),
    volatility,
    arrivalsChangePct: lastWeek ? percentChange(thisWeek.arrived, lastWeek.arrived) : null,
    lastYear: ly ? { ...ly, diffPct: percentChange(thisWeek.avg, ly.avg) } : null,
    weekDays: days
      .map((d, i) => ({ date: d.key, avg: d.avg, pct: percentChange(d.avg, days[i - 1]?.avg ?? null) }))
      .filter((d) => d.date >= weekFrom),
  };
}


// ---------------------------------------------------------------------------
// Auctioneer watchlist: each auctioneer's latest result against their previous one.
// ---------------------------------------------------------------------------

export interface AuctioneerLatest {
  auctioneer: string;
  date: string;
  avg: number | null;
  previousAvg: number | null;
  changePct: number | null;
  /** True if their last auction is within `activeDays` of the latest auction overall. */
  active: boolean;
}

/** Latest-first list; same-day sessions by one auctioneer are combined (weighted). */
export function auctioneerLatest(records: readonly AuctionRecord[], activeDays = 90): AuctioneerLatest[] {
  const overallLatest = records.reduce((acc, r) => (r.date > acc ? r.date : acc), '');
  if (!overallLatest) return [];
  const cutoff = daysBefore(overallLatest, activeDays);
  const result: AuctioneerLatest[] = [];
  for (const [auctioneer, list] of groupBy(records, (r) => r.auctioneer)) {
    const days = aggregateByPeriod(list, 'day');
    const last = days.at(-1);
    if (!last) continue;
    const prev = days.at(-2) ?? null;
    result.push({
      auctioneer,
      date: last.key,
      avg: last.avg,
      previousAvg: prev?.avg ?? null,
      changePct: percentChange(last.avg, prev?.avg ?? null),
      active: last.key >= cutoff,
    });
  }
  return result.sort((a, b) => b.date.localeCompare(a.date) || a.auctioneer.localeCompare(b.auctioneer));
}

/**
 * For each record, the average price at the same auctioneer's previous auction
 * (by date, then source id). Used to show each result's change.
 */
export function previousSessionAvg(records: readonly AuctionRecord[]): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const list of groupBy(records, (r) => r.auctioneer).values()) {
    const ordered = [...list].sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id));
    let prev: number | null = null;
    for (const r of ordered) {
      result.set(r.id, prev);
      if (r.avg !== null) prev = r.avg;
    }
  }
  return result;
}
