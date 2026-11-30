import type { ReactNode } from 'react';
import { t, tn, type MessageKey } from '../i18n';
import type { PriceRange, RangePosition, Volatility, WeekSummary } from '../lib/analytics';
import { formatDate, formatKg, formatPrice } from '../lib/format';
import { ChangePill, CompareBars, IconChip, IconTile, RangeTrack, TileValue } from './ui';

// Descriptive weekly facts only; nothing here suggests selling, holding or buying.
// Rises are shown in green and falls in red, matching the rest of the app.

const POSITION_KEY: Record<RangePosition, MessageKey> = {
  'near the top': 'pos.top',
  'in the upper half': 'pos.upper',
  'in the lower half': 'pos.lower',
  'near the bottom': 'pos.bottom',
  flat: 'pos.flat',
};

const VOLATILITY_KEY: Record<Volatility, MessageKey> = {
  calm: 'week.calm',
  normal: 'week.normal',
  'unusually volatile': 'week.volatile',
};

const ICON = 'h-4 w-4';
const icons = {
  calendar: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  ),
  highLow: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" />
    </svg>
  ),
  swings: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M2 12h3l3-7 4 14 3-9 2 2h5" />
    </svg>
  ),
  arrivals: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7M12 11v10" />
    </svg>
  ),
  lastYear: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </svg>
  ),
  position: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4 12h16" />
      <circle cx="15" cy="12" r="3" />
    </svg>
  ),
};

function pctText(v: number): string {
  return `${Math.abs(v).toFixed(2)}%`;
}

/** Mini bar chart of this week's daily averages, each bar coloured by its move from the previous auction day. */
function DailyBars({ days }: Readonly<{ days: WeekSummary['weekDays'] }>) {
  const avgs = days.map((d) => d.avg).filter((v): v is number => v !== null);
  if (avgs.length === 0) return null;
  const min = Math.min(...avgs);
  const max = Math.max(...avgs);
  const span = max - min;
  return (
    <div className="flex h-24 items-end gap-1.5">
      {days.map((d) => {
        // Bars use a floor so the smallest still shows; height reflects position in the week's range.
        const height = d.avg === null ? 0 : 28 + (span > 0 ? ((d.avg - min) / span) * 72 : 36);
        let colour = 'bg-faint';
        if (d.pct !== null && d.pct > 0.05) colour = 'bg-up';
        else if (d.pct !== null && d.pct < -0.05) colour = 'bg-down';
        const title = `${formatDate(d.date)} · ${formatPrice(d.avg)}${d.pct === null ? '' : ` · ${d.pct > 0 ? '+' : '−'}${pctText(d.pct)}`}`;
        return (
          <div key={d.date} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={title}>
            <div className={`w-full max-w-7 rounded-t-[3px] opacity-85 ${colour}`} style={{ height: `${height}%` }} />
            <span className="text-[10px] text-muted tabular-nums">{d.date.slice(8, 10)}</span>
          </div>
        );
      })}
    </div>
  );
}

function RangeRow({ label, range }: Readonly<{ label: string; range: PriceRange }>) {
  return (
    <div>
      <div className="mb-2 flex justify-between gap-2 text-xs">
        <span className="text-muted">{label}</span>
        <span className="text-right text-ink">{t(POSITION_KEY[range.position])}</span>
      </div>
      <RangeTrack ratio={range.ratio} />
      <div className="mt-1.5 flex justify-between text-[11px] text-muted tabular-nums">
        <span>{formatPrice(range.min, false)}</span>
        <span>{formatPrice(range.max, false)}</span>
      </div>
    </div>
  );
}

/** Three-zone meter (calm / usual / volatile) with a marker for this week. */
function SwingMeter({ ratio, label }: Readonly<{ ratio: number; label: string }>) {
  const SCALE = 2.5; // 0 … 2.5× the typical daily move
  const pct = Math.min(100, Math.max(0, (ratio / SCALE) * 100));
  return (
    <div role="img" aria-label={t('week.meterAria', { label })}>
      <div className="relative flex h-1.5 gap-0.5">
        <div className="h-full rounded-l-full bg-up/40" style={{ width: `${(0.75 / SCALE) * 100}%` }} />
        <div className="h-full bg-line-strong" style={{ width: `${(0.75 / SCALE) * 100}%` }} />
        <div className="h-full flex-1 rounded-r-full bg-down/40" />
        <span
          className="absolute top-1/2 block h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-accent shadow-[0_0_0_3px_var(--color-accent-soft)]"
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="mt-1.5 flex text-[10px] text-muted">
        <span style={{ width: `${(0.75 / SCALE) * 100}%` }}>{t('week.calmShort')}</span>
        <span style={{ width: `${(0.75 / SCALE) * 100}%` }}>{t('week.normalShort')}</span>
        <span className="flex-1 text-right">{t('week.volatileShort')}</span>
      </div>
    </div>
  );
}

function Empty({ children }: Readonly<{ children: ReactNode }>) {
  return <p className="text-[13px] text-muted">{children}</p>;
}

export function WeekSummaryPanel({ summary }: Readonly<{ summary: WeekSummary }>) {
  const { thisWeek, lastWeek, lastYear, volatility, range7, range30, latestAvg } = summary;
  const moveDays = summary.upDays + summary.downDays + summary.flatDays;
  const lastYearLabel = lastYear ? t('week.lastYearShort', { year: lastYear.from.slice(0, 4) }) : '';

  let lastYearSentence: MessageKey = 'week.lastYearLevel';
  if (lastYear?.diffPct != null && lastYear.diffPct > 0) lastYearSentence = 'week.lastYearHigher';
  else if (lastYear?.diffPct != null && lastYear.diffPct < 0) lastYearSentence = 'week.lastYearLower';

  return (
    <section aria-labelledby="week-summary-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <IconChip>{icons.calendar}</IconChip>
          <h2 id="week-summary-title" className="text-[15px] font-medium text-ink">{t('week.title')}</h2>
        </div>
        <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs text-muted">
          {t('week.range', { from: formatDate(thisWeek.from), to: formatDate(thisWeek.to) })} · {tn('common.auctionDays', thisWeek.days)}
        </span>
      </div>

      <div className="grid gap-3 lg:grid-cols-5">
        {/* Lead card: weekly average with this week's daily bars */}
        <div className="card relative overflow-hidden lg:col-span-3">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-surface to-surface opacity-70" aria-hidden />
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent via-accent/50 to-transparent" aria-hidden />
          <div className="relative grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:items-end">
            <div className="min-w-0">
              <div className="text-xs text-muted">{t('week.avg')}</div>
              <div className="mt-1.5 text-[30px] leading-none font-light tracking-tight text-ink tabular-nums">{formatPrice(thisWeek.avg)}</div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                {summary.change !== null && summary.changePct !== null && (
                  <ChangePill value={summary.change}>
                    {formatPrice(Math.abs(summary.change))} ({pctText(summary.changePct)})
                  </ChangePill>
                )}
                <span className="text-muted">{summary.changePct !== null ? t('week.vsLastWeek') : ''}</span>
              </div>
              <p className="mt-2 text-[11px] text-muted">
                {lastWeek ? t('week.lastWeek', { price: formatPrice(lastWeek.avg), days: tn('common.auctionDays', lastWeek.days) }) : t('week.noLastWeek')}
              </p>
            </div>

            <div className="min-w-0">
              <div className="mb-2 text-xs text-muted">{t('week.dailyAvgs')}</div>
              {moveDays === 0 && summary.weekDays.length < 2 ? <Empty>{t('week.movesNone')}</Empty> : <DailyBars days={summary.weekDays} />}
            </div>
          </div>
          <div className="relative flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-xs">
            <span className="text-muted">{t('week.moves')}</span>
            <span className="rounded-full bg-up-soft px-2 py-0.5 font-medium text-up">▲ {t('week.rose', { n: summary.upDays })}</span>
            <span className="rounded-full bg-down-soft px-2 py-0.5 font-medium text-down">▼ {t('week.fell', { n: summary.downDays })}</span>
            {summary.flatDays > 0 && <span className="rounded-full bg-hover px-2 py-0.5 text-muted">{t('week.unchangedCount', { n: summary.flatDays })}</span>}
          </div>
        </div>

        {/* Where the latest price sits */}
        <IconTile
          className="lg:col-span-2"
          icon={icons.position}
          label={t('week.position')}
          footnote={t('week.positionHint', { price: formatPrice(latestAvg), date: formatDate(summary.latestDate) })}
        >
          {latestAvg !== null && (range7 || range30) ? (
            <div className="space-y-4 pt-1">
              {range7 && <RangeRow label={t('week.range7')} range={range7} />}
              {range30 && <RangeRow label={t('week.range30')} range={range30} />}
            </div>
          ) : (
            <Empty>{t('week.noRange')}</Empty>
          )}
        </IconTile>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <IconTile icon={icons.highLow} label={t('week.highLow')} footnote={t('week.highLowHint')}>
          {summary.high && summary.low ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-up">▲ {t('week.high')}</span>
                <span className="text-right">
                  <span className="block text-[15px] text-ink tabular-nums">{formatPrice(summary.high.avg)}</span>
                  <span className="text-[11px] text-muted tabular-nums">{formatDate(summary.high.date)}</span>
                </span>
              </div>
              <div className="h-px bg-line" />
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-down">▼ {t('week.low')}</span>
                <span className="text-right">
                  <span className="block text-[15px] text-ink tabular-nums">{formatPrice(summary.low.avg)}</span>
                  <span className="text-[11px] text-muted tabular-nums">{formatDate(summary.low.date)}</span>
                </span>
              </div>
            </div>
          ) : (
            <Empty>{t('common.unavailable')}</Empty>
          )}
        </IconTile>

        <IconTile
          icon={icons.swings}
          label={t('week.swings')}
          footnote={volatility ? t('week.swingsHint', { week: volatility.thisWeek.toFixed(2), typical: volatility.typical.toFixed(2) }) : undefined}
        >
          {volatility ? (
            <>
              <TileValue>{t(VOLATILITY_KEY[volatility.label])}</TileValue>
              <SwingMeter ratio={volatility.typical > 0 ? volatility.thisWeek / volatility.typical : 1} label={t(VOLATILITY_KEY[volatility.label])} />
            </>
          ) : (
            <Empty>{t('week.swingsNone')}</Empty>
          )}
        </IconTile>

        <IconTile icon={icons.arrivals} label={t('week.arrivals')} footnote={lastWeek ? undefined : t('week.noLastWeek')}>
          <div className="flex flex-wrap items-center gap-2">
            <TileValue>{formatKg(thisWeek.arrived)}</TileValue>
            {summary.arrivalsChangePct !== null && <ChangePill value={summary.arrivalsChangePct}>{pctText(summary.arrivalsChangePct)}</ChangePill>}
          </div>
          {lastWeek && (
            <CompareBars
              items={[
                { label: t('week.thisWeek'), value: thisWeek.arrived, display: formatKg(thisWeek.arrived), highlight: true },
                { label: t('week.lastWeekShort'), value: lastWeek.arrived, display: formatKg(lastWeek.arrived) },
              ]}
            />
          )}
        </IconTile>

        <IconTile
          icon={icons.lastYear}
          label={t('week.lastYear')}
          footnote={
            lastYear ? `${t('week.range', { from: formatDate(lastYear.from), to: formatDate(lastYear.to) })} · ${tn('common.auctionDays', lastYear.days)}` : undefined
          }
        >
          {lastYear ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <TileValue>{formatPrice(lastYear.avg)}</TileValue>
                {lastYear.diffPct !== null && <ChangePill value={lastYear.diffPct}>{pctText(lastYear.diffPct)}</ChangePill>}
              </div>
              {lastYear.diffPct !== null && <p className="text-xs text-muted">{t(lastYearSentence, { pct: Math.abs(lastYear.diffPct).toFixed(2) })}</p>}
              <CompareBars
                items={[
                  { label: t('week.thisWeek'), value: thisWeek.avg, display: formatPrice(thisWeek.avg, false), highlight: true },
                  { label: lastYearLabel, value: lastYear.avg, display: formatPrice(lastYear.avg, false) },
                ]}
              />
            </>
          ) : (
            <Empty>{t('week.lastYearNone')}</Empty>
          )}
        </IconTile>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        <span className="font-medium text-body">{t('week.disclaimerStrong')}</span> {t('week.disclaimer')}
      </p>
    </section>
  );
}
