// Price-alert rules shared by the app and the service worker. vite.pwa.ts compiles this
// file into sw.js for background checks, so it must stay self-contained: no imports.
// Alerts state facts about published prices only; they never suggest buying or selling.

/** The visitor's alert: tell me when the latest auction-day average is at or above / at or below a price (₹/kg). */
export interface PriceAlert {
  above: number | null;
  below: number | null;
}

/** One auction day's volume-weighted average (null when nothing was sold). */
export interface DayPrice {
  date: string;
  avg: number | null;
}

export interface AlertHit {
  kind: 'above' | 'below';
  target: number;
  /** The average rounded to the rupee, as the app shows it. */
  avg: number;
  date: string;
}

/** Notification text in the visitor's language, with {price}, {target} and {date} placeholders. */
export interface AlertText {
  titleAbove: string;
  titleBelow: string;
  body: string;
}

/** What the service worker needs: the alert, its text, and which hit was last notified. */
export interface AlertSettings {
  alert: PriceAlert;
  text: AlertText;
  notified: string | null;
}

export const MAX_ALERT_PRICE = 100_000;

/** Shared by the page and the service worker: Cache Storage is the one store both can read. */
export const SETTINGS_CACHE = 'elakka-settings';
/** Relative to the site's base path. */
export const SETTINGS_PATH = 'settings/alert.json';
export const ALERT_SYNC_TAG = 'elakka-price-alert';

function validPrice(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= MAX_ALERT_PRICE ? v : null;
}

/** A stored alert, or null if it's missing, has no price, or "below" isn't under "above". */
export function readAlert(raw: unknown): PriceAlert | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const above = validPrice(r.above);
  const below = validPrice(r.below);
  if (above === null && below === null) return null;
  if (above !== null && below !== null && below >= above) return null;
  return { above, below };
}

export function readSettings(raw: unknown): AlertSettings | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const alert = readAlert(r.alert);
  const text = r.text as Record<string, unknown> | null | undefined;
  if (!alert || typeof text !== 'object' || text === null) return null;
  const { titleAbove, titleBelow, body } = text;
  if (typeof titleAbove !== 'string' || typeof titleBelow !== 'string' || typeof body !== 'string') return null;
  return { alert, text: { titleAbove, titleBelow, body }, notified: typeof r.notified === 'string' ? r.notified : null };
}

function isValidRow(r: readonly unknown[]): boolean {
  return (r[9] === 'ok' || r[9] === 'cleaned') && typeof r[1] === 'string';
}

/**
 * The latest auction day in data/auctions.json's compact rows
 * ([id, date, auctioneer, lots, arrived, sold, max, min, avg, status, issues?]) and its
 * average Σ(avg × sold) / Σ sold over valid rows: the same rule the app uses.
 */
export function latestDayPrice(rows: ReadonlyArray<readonly unknown[]>): DayPrice | null {
  let date = '';
  for (const r of rows) {
    if (isValidRow(r) && (r[1] as string) > date) date = r[1] as string;
  }
  if (date === '') return null;
  let weighted = 0;
  let weight = 0;
  for (const r of rows) {
    const avg = r[8];
    const sold = r[5];
    if (r[1] === date && isValidRow(r) && typeof avg === 'number' && typeof sold === 'number' && sold > 0) {
      weighted += avg * sold;
      weight += sold;
    }
  }
  return { date, avg: weight > 0 ? weighted / weight : null };
}

/** Whether the day's average meets the alert. Compared in whole rupees, as displayed. */
export function alertHit(alert: PriceAlert | null, day: DayPrice | null): AlertHit | null {
  if (!alert || !day || day.avg === null) return null;
  const avg = Math.round(day.avg);
  if (alert.above !== null && avg >= alert.above) return { kind: 'above', target: alert.above, avg, date: day.date };
  if (alert.below !== null && avg <= alert.below) return { kind: 'below', target: alert.below, avg, date: day.date };
  return null;
}

/** Identifies a hit so each auction day notifies once per alert price. */
export function hitKey(hit: AlertHit): string {
  return `${hit.date}|${hit.kind}|${hit.target}`;
}

function rupees(n: number): string {
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

/** Fill {price}, {target} and {date} (DD-MM-YYYY) in a notification template. */
export function fillAlertText(template: string, hit: AlertHit): string {
  const [y, m, d] = hit.date.split('-');
  return template
    .replace(/\{price\}/g, rupees(hit.avg))
    .replace(/\{target\}/g, rupees(hit.target))
    .replace(/\{date\}/g, `${d}-${m}-${y}`);
}
