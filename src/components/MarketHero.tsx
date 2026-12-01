import { t, tn } from '../i18n';
import type { AuctionRecord } from '../data/types';
import { percentChange, type Aggregate, type LatestComparison } from '../lib/analytics';
import { formatDate, formatInt, formatKg, formatPrice, formatTimeOnDay, formatWeekday } from '../lib/format';
import { Sparkline } from './Sparkline';
import { arrowOf, Avatar, ChangePill, IconTile, MeterBar, RangeTrack, TileValue, toneClass } from './ui';

const SPARK_DAYS = 30;

/** Low–high bar with the day's average marked, like a trading app's "day range". */
function DayRange({ min, max, avg }: Readonly<{ min: number | null; max: number | null; avg: number | null }>) {
  if (min === null || max === null || avg === null) return null;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between text-xs text-muted">
        <span>{t('dash.dayRange')}</span>
      </div>
      <RangeTrack ratio={max > min ? (avg - min) / (max - min) : null} />
      <div className="mt-2 flex justify-between text-xs tabular-nums">
        <span>
          <span className="text-muted">{t('dash.low')}</span> <span className="text-ink">{formatPrice(min, false)}</span>
        </span>
        <span>
          <span className="text-muted">{t('dash.avgShort')}</span> <span className="text-accent">{formatPrice(avg, false)}</span>
        </span>
        <span>
          <span className="text-muted">{t('dash.high')}</span> <span className="text-ink">{formatPrice(max, false)}</span>
        </span>
      </div>
    </div>
  );
}

const ICON = 'h-4 w-4';
const icons = {
  arrived: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7M12 11v10" />
    </svg>
  ),
  sold: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M20 12l-8 8-9-9V3h8l9 9z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </svg>
  ),
  lots: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 13l9 5 9-5M3 17l9 5 9-5" />
    </svg>
  ),
};

/** The auctioneers behind the day's average: badge, name, their own average and share of volume. */
function DayAuctioneers({ sessions, totalSold }: Readonly<{ sessions: AuctionRecord[]; totalSold: number }>) {
  if (sessions.length === 0) return null;
  return (
    <div className="relative border-t border-line px-5 py-4">
      <div className="mb-2.5 text-xs text-muted">{sessions.length === 1 ? t('dash.auctionedBy') : t('dash.auctionsToday')}</div>
      <ul className="space-y-3">
        {sessions.map((r) => {
          const share = totalSold > 0 && r.sold !== null ? (r.sold / totalSold) * 100 : null;
          return (
            <li key={r.id}>
              <div className="flex items-center gap-3">
                <Avatar name={r.auctioneer} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] text-ink" title={r.auctioneer}>
                    {r.auctioneer}
                  </div>
                  {sessions.length > 1 && share !== null && (
                    <div className="mt-1 flex items-center gap-2">
                      <div className="w-24 shrink-0">
                        <MeterBar pct={share} tone="leaf" />
                      </div>
                      <span className="text-[11px] text-muted">{t('cmp.share', { pct: share.toFixed(1) })}</span>
                    </div>
                  )}
                  {r.seenAt && (
                    <div className="mt-0.5 text-[11px] text-muted" title={t('time.note')}>
                      {t('time.found', { time: formatTimeOnDay(r.seenAt, r.date) })}
                    </div>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[11px] text-muted">{t('col.sold')}</div>
                  <div className="text-[13px] text-ink tabular-nums">{formatKg(r.sold)}</div>
                </div>
              </div>
              {/* This auction's lowest, average and highest lot prices */}
              <dl className="mt-2 ml-11 grid grid-cols-3 gap-px overflow-hidden rounded border border-line bg-line text-center">
                {(
                  [
                    ['dash.low', r.min, false],
                    ['dash.sessionAvg', r.avg, true],
                    ['dash.high', r.max, false],
                  ] as const
                ).map(([label, price, main]) => (
                  <div key={label} className={`px-1.5 py-1.5 ${main ? 'bg-accent-soft' : 'bg-surface'}`}>
                    <dt className="text-[11px] text-muted">{t(label)}</dt>
                    <dd className={`text-[13px] whitespace-nowrap tabular-nums ${main ? 'font-medium text-ink' : 'text-body'}`}>{formatPrice(price)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      {sessions.some((r) => r.seenAt) && <p className="mt-3 text-[11px] text-faint">{t('time.note')}</p>}
    </div>
  );
}

/** Headline price card plus quantity tiles for the latest auction day. */
export function MarketHero({
  comparison,
  trend,
  sessions,
  updatedAt,
}: Readonly<{ comparison: LatestComparison; trend: Aggregate[]; sessions: AuctionRecord[]; /** When the prices last changed (ISO). */ updatedAt?: string }>) {
  const { latest, previous, change, changePct } = comparison;
  const spark = trend.slice(-SPARK_DAYS);
  const sparkChange = percentChange(spark.at(-1)?.avg ?? null, spark[0]?.avg ?? null);
  const sellThrough = latest.arrived > 0 ? (latest.sold / latest.arrived) * 100 : null;

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {/* Headline price */}
      <section className="card relative flex flex-col overflow-hidden lg:col-span-2" aria-label={t('dash.avg')}>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-surface to-surface opacity-80" aria-hidden />
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent via-accent/50 to-transparent" aria-hidden />

        <div className="relative grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] sm:items-end">
          <div className="min-w-0">
            <div className="text-xs text-muted">{t('dash.avg')}</div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-[34px] leading-none font-light tracking-tight text-ink tabular-nums sm:text-[40px]">{formatPrice(latest.avg)}</span>
              <span className="text-sm text-muted">{t('common.perKg')}</span>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              {t('time.auctionOn', { date: `${formatWeekday(latest.key)}, ${formatDate(latest.key)}` })}
              {updatedAt && (
                <>
                  {' · '}
                  <span className="whitespace-nowrap">{t('time.updated', { time: formatTimeOnDay(updatedAt, latest.key) })}</span>
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {changePct !== null && change !== null ? (
                <ChangePill value={change}>
                  {formatPrice(Math.abs(change))} ({Math.abs(changePct).toFixed(2)}%)
                </ChangePill>
              ) : null}
              <span className="text-muted">
                {previous ? t('dash.vsPrev', { price: formatPrice(previous.avg), date: formatDate(previous.key) }) : t('dash.noPrevious')}
              </span>
            </div>
            {sessions.length > 0 && (
              <p className="mt-2.5 flex min-w-0 items-center gap-1.5 text-[13px] text-body">
                {sessions.length === 1 ? (
                  <>
                    <span className="shrink-0 text-muted">{t('dash.by')}</span>
                    <span className="truncate font-medium text-ink" title={sessions[0]?.auctioneer}>
                      {sessions[0]?.auctioneer}
                    </span>
                  </>
                ) : (
                  <span className="text-muted">{t('dash.acrossAuctioneers', { n: sessions.length })}</span>
                )}
              </p>
            )}
            <p className="mt-1 text-[11px] text-muted">{t('dash.avgHint')}</p>
          </div>

          {spark.length > 1 && (
            <div className="min-w-0">
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="text-muted">{t('dash.trend30', { n: spark.length })}</span>
                <span className={`tabular-nums ${toneClass(sparkChange) || 'text-muted'}`}>
                  {sparkChange === null ? '' : `${arrowOf(sparkChange)} ${Math.abs(sparkChange).toFixed(2)}%`}
                </span>
              </div>
              <Sparkline
                values={spark.map((d) => d.avg)}
                className={`h-16 w-full ${toneClass(sparkChange) || 'text-accent'}`}
                ariaLabel={t('dash.sparkAria', { n: spark.length })}
              />
            </div>
          )}
        </div>

        <div className="relative border-t border-line px-5 py-4">
          <DayRange min={latest.min} max={latest.max} avg={latest.avg} />
        </div>

        <DayAuctioneers sessions={sessions} totalSold={latest.sold} />
      </section>

      {/* Quantity tiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
        <IconTile icon={icons.arrived} label={t('dash.arrived')}>
          <TileValue>{formatKg(latest.arrived)}</TileValue>
        </IconTile>
        <IconTile icon={icons.sold} label={t('dash.sold')}>
          <TileValue>{formatKg(latest.sold)}</TileValue>
          {sellThrough !== null && (
            <div>
              <div className="h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, sellThrough)}%` }} />
              </div>
              <div className="mt-1 text-[11px] text-muted">{t('dash.sellThrough', { pct: sellThrough.toFixed(1) })}</div>
            </div>
          )}
        </IconTile>
        <div className="col-span-2 lg:col-span-1">
          <IconTile icon={icons.lots} label={t('dash.lots')}>
            <TileValue>{formatInt(latest.lots)}</TileValue>
            <div className="text-[11px] text-muted">{tn('common.auctions', latest.sessions)}</div>
          </IconTile>
        </div>
      </div>
    </div>
  );
}
