import type { ReactNode } from 'react';
import { t, type MessageKey } from '../i18n';

export function PageHeader({ title, subtitle, actions }: Readonly<{ title: string; subtitle?: ReactNode; actions?: ReactNode }>) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-normal text-ink">{title}</h1>
        {subtitle && <div className="mt-1 text-[13px] text-muted">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Makes clear that figures are published results, not a live feed (BR-010). */
export function PublishedBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
      {t('common.published')}
    </span>
  );
}

export type Tone = 'default' | 'up' | 'down' | 'accent';
const TONE_CLASS: Record<Tone, string> = { default: 'text-ink', up: 'text-up', down: 'text-down', accent: 'text-accent' };

export function toneOf(v: number | null | undefined): Tone {
  if (v === null || v === undefined || v === 0) return 'default';
  return v > 0 ? 'up' : 'down';
}

export function toneClass(v: number | null | undefined): string {
  const tone = toneOf(v);
  return tone === 'default' ? '' : TONE_CLASS[tone];
}

export function arrowOf(v: number | null | undefined): string {
  if (v === null || v === undefined || v === 0) return '';
  return v > 0 ? '▲' : '▼';
}

export function Section({ title, actions, children, icon }: Readonly<{ title: ReactNode; actions?: ReactNode; children: ReactNode; icon?: ReactNode }>) {
  return (
    <section className="card min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <IconChip>{icon}</IconChip>}
          <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="px-4 py-12 text-center text-[13px] text-muted">{children}</div>;
}

export function Pagination({
  page,
  pageCount,
  total,
  onPage,
}: Readonly<{ page: number; pageCount: number; total: number; onPage: (p: number) => void }>) {
  if (pageCount <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs text-muted">
      <span>{t('common.pageOf', { page, count: pageCount, total: total.toLocaleString('en-IN') })}</span>
      <div className="flex gap-2">
        <button type="button" className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t('common.previous')}
        </button>
        <button type="button" className="btn" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
          {t('common.next')}
        </button>
      </div>
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  ok: 'bg-up-soft text-up',
  cleaned: 'bg-accent-soft text-accent',
  invalid: 'bg-down-soft text-down',
  duplicate: 'bg-hover text-muted',
};

export function StatusPill({ status }: Readonly<{ status: string }>) {
  const known = status in STATUS_STYLE;
  return (
    <span className={`rounded-[2px] px-1.5 py-0.5 text-[11px] ${STATUS_STYLE[status] ?? ''}`}>{known ? t(`status.${status}` as MessageKey) : status}</span>
  );
}

// ---------------------------------------------------------------------------
// Premium card pieces shared by the price card and the weekly summary.
// ---------------------------------------------------------------------------

const PILL_TONE = {
  up: 'bg-up-soft text-up',
  down: 'bg-down-soft text-down',
  flat: 'bg-hover text-muted',
} as const;

/** Rounded red/green chip for a change, e.g. "▼ ₹10.45 (0.36%)". */
export function ChangePill({ value, children }: Readonly<{ value: number | null; children: ReactNode }>) {
  let tone: keyof typeof PILL_TONE = 'flat';
  if (value !== null && value > 0) tone = 'up';
  else if (value !== null && value < 0) tone = 'down';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums ${PILL_TONE[tone]}`}>
      {arrowOf(value)} {children}
    </span>
  );
}

/** Round icon chip used at the top of tiles. */
export function IconChip({ children }: Readonly<{ children: ReactNode }>) {
  return <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">{children}</span>;
}

/** Card with an icon chip and label, then content. */
export function IconTile({
  icon,
  label,
  children,
  footnote,
  className = '',
}: Readonly<{ icon: ReactNode; label: string; children: ReactNode; footnote?: ReactNode; className?: string }>) {
  return (
    <div className={`card flex min-w-0 flex-col gap-2.5 p-4 transition-colors hover:border-line-strong ${className}`}>
      <div className="flex items-center gap-2.5">
        <IconChip>{icon}</IconChip>
        <h3 className="text-xs text-muted">{label}</h3>
      </div>
      <div className="flex flex-1 flex-col gap-2 text-[13px] text-body">{children}</div>
      {footnote && <div className="text-[11px] leading-snug text-muted">{footnote}</div>}
    </div>
  );
}

/** Low–high track with a marker, like a trading app's day range. `ratio` is 0–1, or null for "no spread". */
export function RangeTrack({ ratio, ariaLabel }: Readonly<{ ratio: number | null; ariaLabel?: string }>) {
  const pct = ratio === null ? 50 : Math.min(100, Math.max(0, ratio * 100));
  return (
    <div className="relative h-1.5 rounded-full bg-gradient-to-r from-down/35 via-line-strong to-up/35" role={ariaLabel ? 'img' : undefined} aria-label={ariaLabel}>
      <span
        className="absolute top-1/2 block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-[0_0_0_3px_var(--color-accent-soft)]"
        style={{ left: `${pct}%` }}
      />
    </div>
  );
}

/** Horizontal bars comparing a few values; the highlighted one uses the accent colour. */
export function CompareBars({ items }: Readonly<{ items: Array<{ label: string; value: number | null; display: string; highlight?: boolean }> }>) {
  const max = Math.max(...items.map((i) => i.value ?? 0), 0);
  return (
    <div className="space-y-1.5">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-0.5 flex justify-between gap-2 text-[11px]">
            <span className="text-muted">{item.label}</span>
            <span className={`tabular-nums ${item.highlight ? 'text-ink' : 'text-muted'}`}>{item.display}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div
              className={`h-full rounded-full ${item.highlight ? 'bg-accent' : 'bg-faint'}`}
              style={{ width: `${max > 0 && item.value !== null ? (item.value / max) * 100 : 0}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Large, light figure used inside tiles. */
export function TileValue({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="text-[17px] leading-tight font-light whitespace-nowrap text-ink tabular-nums sm:text-xl">{children}</div>;
}

// --- Auctioneer badge -------------------------------------------------------

const NAME_NOISE = new Set(['THE', 'PVT', 'PVT.', 'LTD', 'LTD.', 'LIMITED', 'PRIVATE', 'COMPANY', 'CO', 'CO.', '&', 'AND', 'OF']);

export function initials(name: string): string {
  const words = name
    .replace(/[,()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !NAME_NOISE.has(w.toUpperCase()));
  return (words.slice(0, 2).map((w) => w[0]).join('') || name.slice(0, 2)).toUpperCase();
}

function hueOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

/** Initials badge with a stable per-auctioneer hue that works in light and dark themes. */
export function Avatar({ name, size = 'md' }: Readonly<{ name: string; size?: 'md' | 'lg' }>) {
  const colour = `hsl(${hueOf(name)} 45% 50%)`;
  const dims = size === 'lg' ? 'h-11 w-11 text-sm' : 'h-8 w-8 text-[11px]';
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-semibold ${dims}`}
      style={{ color: colour, backgroundColor: `color-mix(in srgb, ${colour} 14%, transparent)` }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

/** Thin horizontal bar, 0–100%. */
export function MeterBar({ pct, tone = 'accent' }: Readonly<{ pct: number; tone?: 'accent' | 'leaf' | 'muted' }>) {
  const colour = { accent: 'bg-accent', leaf: 'bg-leaf', muted: 'bg-faint' }[tone];
  return (
    <div className="h-1 overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full ${colour}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

/** Card wrapper for a page's filter controls. */
export function Toolbar({ children }: Readonly<{ children: ReactNode }>) {
  return <div className="card mb-4 space-y-3 p-3">{children}</div>;
}
