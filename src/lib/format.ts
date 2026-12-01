// Display formatting: INR, Indian digit grouping, DD-MM-YYYY dates, IST times.
// Digits stay in the en-IN style in both languages; words come from the i18n files.

import { getLang, t } from '../i18n';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const int = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const ist = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

function missing(v: number | null | undefined): v is null | undefined {
  return v === null || v === undefined || Number.isNaN(v);
}

export function unavailable(): string {
  return t('common.unavailable');
}

/** ₹/kg price. Missing values are shown as unavailable, never as zero (BR-007). */
export function formatPrice(v: number | null | undefined, decimals = true): string {
  if (missing(v)) return unavailable();
  return decimals ? inr.format(v) : inr0.format(v);
}

export function formatKg(v: number | null | undefined): string {
  if (missing(v)) return unavailable();
  return t('common.kgValue', { v: num.format(v) });
}

export function formatInt(v: number | null | undefined): string {
  if (missing(v)) return unavailable();
  return int.format(v);
}

function signOf(v: number): string {
  if (v > 0) return '+';
  if (v < 0) return '−';
  return '';
}

export function formatSignedPrice(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return unavailable();
  return `${signOf(v)}${inr.format(Math.abs(v))}`;
}

export function formatPercent(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return unavailable();
  return `${signOf(v)}${Math.abs(v).toFixed(2)}%`;
}

/** YYYY-MM-DD → DD-MM-YYYY without going through Date (avoids timezone shifts). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return unavailable();
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

/** Timestamp → DD-MM-YYYY hh:mm am/pm IST */
export function formatDateTimeIst(iso: string | null | undefined): string {
  if (!iso) return unavailable();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return unavailable();
  const parts = Object.fromEntries(ist.formatToParts(date).map((p) => [p.type, p.value]));
  const period = parts.dayPeriod ? ` ${parts.dayPeriod.toLowerCase()}` : '';
  return `${parts.day}-${parts.month}-${parts.year} ${parts.hour}:${parts.minute}${period} ${t('common.ist')}`;
}

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ml: ['ജനു', 'ഫെബ്രു', 'മാർ', 'ഏപ്രി', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗ', 'സെപ്റ്റ', 'ഒക്ടോ', 'നവ', 'ഡിസ'],
} as const;

export function monthName(m: number): string {
  return MONTHS[getLang()][m - 1] ?? String(m);
}

const WEEKDAY = {
  en: new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }),
  ml: new Intl.DateTimeFormat('ml-IN', { weekday: 'long', timeZone: 'UTC' }),
};

/** Day name for an ISO date, e.g. "Saturday" / "ശനിയാഴ്‌ച". */
export function formatWeekday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : WEEKDAY[getLang()].format(d);
}

const istTime = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });

const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD

/** Just the time when the timestamp falls on `isoDate` in IST; otherwise date and time. */
export function formatTimeOnDay(iso: string | null | undefined, isoDate: string): string {
  if (!iso) return unavailable();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return unavailable();
  return istDay.format(date) === isoDate ? formatTimeIst(iso) : formatDateTimeIst(iso);
}

/** Timestamp → "hh:mm am IST" */
export function formatTimeIst(iso: string | null | undefined): string {
  if (!iso) return unavailable();
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return unavailable();
  return `${istTime.format(date).toLowerCase()} ${t('common.ist')}`;
}
