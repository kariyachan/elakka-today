import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuctionData } from '../data/DataProvider';
import { t, tn, type MessageKey } from '../i18n';
import { aggregateByPeriod, auctioneerSummaries, daysBefore, filterRecords, totals, type AuctioneerSummary } from '../lib/analytics';
import { formatDate, formatInt, formatKg, formatPrice } from '../lib/format';
import { NARROW_QUERY, useMediaQuery } from '../lib/useMediaQuery';
import { AXIS, CHART_COLORS, EChart } from '../components/EChart';
import { Icon } from '../components/icons';
import { Avatar, EmptyState, IconTile, MeterBar, PageHeader, PublishedBadge, Section, TileValue, Toolbar } from '../components/ui';

type Mode = 'day' | 'range';
type SortKey = 'avg-desc' | 'avg-asc' | 'max-desc' | 'sold-desc' | 'sessions-desc' | 'name';
const SORTS: Array<{ key: SortKey; label: MessageKey }> = [
  { key: 'avg-desc', label: 'sort.avgHigh' },
  { key: 'avg-asc', label: 'sort.avgLow' },
  { key: 'max-desc', label: 'sort.maxHigh' },
  { key: 'sold-desc', label: 'sort.sold' },
  { key: 'sessions-desc', label: 'sort.sessions' },
  { key: 'name', label: 'sort.name' },
];
const TREND_LINES = 5;
const PRESETS: Array<{ label: MessageKey; days: number }> = [
  { label: 'preset.30d', days: 30 },
  { label: 'preset.90d', days: 90 },
  { label: 'preset.1y', days: 365 },
  { label: 'preset.3y', days: 365 * 3 },
];
const MEDALS = ['#d4a017', '#9aa3ae', '#b87333'];

function isSortKey(v: string | null): v is SortKey {
  return SORTS.some((s) => s.key === v);
}

function byNumber(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return dir * (a - b);
}

function sortSummaries(list: AuctioneerSummary[], key: SortKey): AuctioneerSummary[] {
  const sorters: Record<SortKey, (a: AuctioneerSummary, b: AuctioneerSummary) => number> = {
    'avg-desc': (a, b) => byNumber(a.avg, b.avg, -1),
    'avg-asc': (a, b) => byNumber(a.avg, b.avg, 1),
    'max-desc': (a, b) => byNumber(a.max, b.max, -1),
    'sold-desc': (a, b) => b.sold - a.sold,
    'sessions-desc': (a, b) => b.sessions - a.sessions || byNumber(a.avg, b.avg, -1),
    name: (a, b) => a.auctioneer.localeCompare(b.auctioneer),
  };
  return [...list].sort(sorters[key]);
}

const rupeeAxis = (v: number) => `₹${v.toLocaleString('en-IN')}`;

function Medal({ rank }: Readonly<{ rank: number }>) {
  const colour = MEDALS[rank - 1] ?? '#8a919c';
  return (
    <span
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums"
      style={{ color: colour, backgroundColor: `color-mix(in srgb, ${colour} 16%, transparent)` }}
    >
      {rank}
    </span>
  );
}

/** Top three auctioneers by average price. */
function Podium({ leaders }: Readonly<{ leaders: AuctioneerSummary[] }>) {
  const topAvg = leaders[0]?.avg ?? null;
  return (
    <section className="card relative overflow-hidden lg:col-span-2" aria-label={t('cmp.podium')}>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-surface to-surface opacity-70" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent via-accent/50 to-transparent" aria-hidden />
      <div className="relative flex items-center gap-2.5 px-5 pt-4">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-accent">{Icon.trophy}</span>
        <h2 className="text-[13px] font-medium text-ink">{t('cmp.podium')}</h2>
      </div>
      <ol className="relative grid gap-px p-5 pt-4 sm:grid-cols-3 sm:gap-4">
        {leaders.map((s, i) => (
          <li key={s.auctioneer} className={`flex min-w-0 items-center gap-3 py-2 sm:flex-col sm:items-start sm:py-0 ${i === 0 ? '' : 'sm:pt-3'}`}>
            <div className="flex items-center gap-2">
              <Medal rank={i + 1} />
              <Avatar name={s.auctioneer} size="lg" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-[13px] leading-snug text-ink" title={s.auctioneer}>
                {s.auctioneer}
              </div>
              <div className={`mt-1 font-light tracking-tight tabular-nums ${i === 0 ? 'text-2xl text-accent' : 'text-xl text-ink'}`}>{formatPrice(s.avg)}</div>
              <div className="text-[11px] text-muted">
                {i === 0 || topAvg === null || s.avg === null
                  ? tn('common.auctions', s.sessions)
                  : t('cmp.gapToTop', { amount: formatPrice(topAvg - s.avg) })}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Auctioneers() {
  const data = useAuctionData();
  const [params, setParams] = useSearchParams();
  const dates = useMemo(() => [...new Set(data.valid.map((r) => r.date))].sort((a, b) => a.localeCompare(b)), [data.valid]);
  const latest = dates.at(-1) ?? '';

  const mode: Mode = params.get('mode') === 'range' ? 'range' : 'day';
  const date = params.get('date') ?? latest;
  const from = params.get('from') ?? daysBefore(latest, 365);
  const to = params.get('to') ?? latest;
  const narrow = useMediaQuery(NARROW_QUERY);
  const sortParam = params.get('sort');
  const sortKey: SortKey = isSortKey(sortParam) ? sortParam : 'avg-desc';

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  const records = useMemo(
    () => (mode === 'day' ? filterRecords(data.valid, { from: date, to: date }) : filterRecords(data.valid, { from, to })),
    [data.valid, mode, date, from, to],
  );
  const summaries = useMemo(() => auctioneerSummaries(records), [records]);
  const ranked = useMemo(() => sortSummaries(summaries, 'avg-desc').filter((s) => s.avg !== null), [summaries]);
  const rankOf = useMemo(() => new Map(ranked.map((s, i) => [s.auctioneer, i + 1])), [ranked]);
  const sorted = useMemo(() => sortSummaries(summaries, sortKey), [summaries, sortKey]);
  const overall = useMemo(() => totals(records), [records]);

  const top = ranked[0];
  const bottom = ranked.at(-1);
  const gap = top?.avg != null && bottom?.avg != null && ranked.length > 1 ? top.avg - bottom.avg : null;
  const gapPct = gap !== null && bottom?.avg ? (gap / bottom.avg) * 100 : null;
  const avgMin = bottom?.avg ?? 0;
  const avgMax = top?.avg ?? 0;
  const avgBar = (v: number | null) => (v === null ? 0 : avgMax > avgMin ? 25 + ((v - avgMin) / (avgMax - avgMin)) * 75 : 100);
  const share = (s: AuctioneerSummary) => (overall.sold > 0 ? (s.sold / overall.sold) * 100 : 0);

  const dateIndex = dates.indexOf(date);
  const prevDate = dateIndex > 0 ? dates[dateIndex - 1] : dates.findLast((d) => d < date);
  const nextDate = dateIndex >= 0 ? dates[dateIndex + 1] : dates.find((d) => d > date);

  const chartOption = useMemo(() => {
    if (mode === 'day') {
      const byAvg = [...summaries].filter((s) => s.avg !== null).sort((a, b) => (a.avg ?? 0) - (b.avg ?? 0));
      // On phones the names sit above each bar so the bars can use the full width;
      // the value axis is dropped because every bar is labelled with its price.
      const nameLabel = narrow
        ? { ...AXIS.category.axisLabel, inside: true, align: 'left', verticalAlign: 'bottom', padding: [0, 0, 11, 0], color: CHART_COLORS.label, width: 260, overflow: 'truncate' }
        : { ...AXIS.category.axisLabel, width: 220, overflow: 'truncate' };
      return {
        legend: { show: false },
        grid: narrow ? { left: 4, right: 64, top: 18, bottom: 4, containLabel: false } : { left: 8, right: 72, top: 8, bottom: 8, containLabel: true },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => formatPrice(v) },
        // Bars start at zero so small price gaps aren't visually exaggerated.
        xAxis: narrow
          ? { type: 'value', min: 0, axisLabel: { show: false }, splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false } }
          : { type: 'value', min: 0, ...AXIS.value, axisLabel: { ...AXIS.value.axisLabel, formatter: rupeeAxis } },
        yAxis: { type: 'category', data: byAvg.map((s) => s.auctioneer), ...AXIS.category, axisLine: { show: !narrow }, axisLabel: nameLabel, z: 3 },
        series: [
          {
            name: t('chart.avgPrice'),
            type: 'bar',
            data: byAvg.map((s) => s.avg),
            color: CHART_COLORS.avg,
            barMaxWidth: narrow ? 12 : 18,
            itemStyle: { borderRadius: [0, 3, 3, 0] },
            label: { show: true, position: 'right', fontSize: 11, color: CHART_COLORS.label, formatter: (p: { value: number }) => formatPrice(p.value, false) },
          },
        ],
      };
    }
    const leaders = [...summaries].sort((a, b) => b.sold - a.sold).slice(0, TREND_LINES).map((s) => s.auctioneer);
    const months = aggregateByPeriod(records, 'month');
    return {
      grid: { left: 56, right: 16, top: 56, bottom: 28 },
      tooltip: { trigger: 'axis', valueFormatter: (v: number) => formatPrice(v, false) },
      legend: { top: 0, type: 'scroll' },
      xAxis: { type: 'category', data: months.map((m) => m.label), ...AXIS.category },
      yAxis: { type: 'value', scale: true, ...AXIS.value, axisLabel: { ...AXIS.value.axisLabel, formatter: rupeeAxis } },
      series: leaders.map((name, i) => {
        const byMonth = new Map(aggregateByPeriod(records.filter((r) => r.auctioneer === name), 'month').map((m) => [m.key, m.avg]));
        return {
          name,
          type: 'line',
          connectNulls: true,
          showSymbol: false,
          color: CHART_COLORS.series[i],
          data: months.map((m) => byMonth.get(m.key)?.toFixed(2) ?? null),
        };
      }),
    };
  }, [mode, summaries, records, narrow]);

  const resultsLink = mode === 'day' ? `/results?from=${date}&to=${date}` : `/results?from=${from}&to=${to}`;
  const periodNote = mode === 'day' ? formatDate(date) : t('cmp.rangeNote', { from: formatDate(from), to: formatDate(to) });

  return (
    <>
      <PageHeader title={t('cmp.title')} subtitle={<PublishedBadge />} />

      <Toolbar>
        <div className="flex flex-wrap items-end gap-3">
          <div className="segmented" role="tablist" aria-label={t('cmp.mode')}>
            {(['day', 'range'] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => update({ mode: m === 'range' ? 'range' : '' })}>
                {m === 'day' ? t('cmp.modeDay') : t('cmp.modeRange')}
              </button>
            ))}
          </div>
          {mode === 'day' ? (
            <>
              <div>
                <label htmlFor="a-date" className="label">{t('cmp.date')}</label>
                <input id="a-date" type="date" className="input" value={date} max={latest} onChange={(e) => update({ date: e.target.value })} />
              </div>
              <div className="flex gap-2">
                <button type="button" className="btn" disabled={!prevDate} onClick={() => prevDate && update({ date: prevDate })}>
                  {t('cmp.prev')}
                </button>
                <button type="button" className="btn" disabled={!nextDate} onClick={() => nextDate && update({ date: nextDate })}>
                  {t('cmp.next')}
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="a-from" className="label">{t('common.from')}</label>
                <input id="a-from" type="date" className="input" value={from} max={to} onChange={(e) => update({ from: e.target.value })} />
              </div>
              <div>
                <label htmlFor="a-to" className="label">{t('common.to')}</label>
                <input id="a-to" type="date" className="input" value={to} min={from} max={latest} onChange={(e) => update({ to: e.target.value })} />
              </div>
              <div className="segmented flex-wrap">
                {PRESETS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    aria-pressed={from === daysBefore(latest, p.days) && to === latest}
                    onClick={() => update({ from: daysBefore(latest, p.days), to: latest })}
                  >
                    {t(p.label)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Toolbar>

      {summaries.length === 0 ? (
        <div className="card">
          <EmptyState>
            {mode === 'day' ? t('cmp.noDay', { date: formatDate(date) }) : t('cmp.noRange')}
            {mode === 'day' && prevDate && (
              <button type="button" className="btn-link ml-2" onClick={() => update({ date: prevDate })}>
                {t('cmp.goTo', { date: formatDate(prevDate) })}
              </button>
            )}
          </EmptyState>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 lg:grid-cols-3">
            <Podium leaders={ranked.slice(0, 3)} />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <IconTile icon={Icon.users} label={t('cmp.auctioneers')} footnote={periodNote}>
                <TileValue>{formatInt(summaries.length)}</TileValue>
                <div className="text-[11px] text-muted">{tn('common.auctions', overall.sessions)}</div>
              </IconTile>
              <IconTile icon={Icon.gap} label={t('cmp.spread')}>
                {gap === null ? (
                  <p className="text-[13px] text-muted">{t('cmp.gapNone')}</p>
                ) : (
                  <>
                    <TileValue>{formatPrice(gap)}</TileValue>
                    {gapPct !== null && <div className="text-[11px] text-muted">{gapPct.toFixed(2)}%</div>}
                  </>
                )}
              </IconTile>
              <div className="col-span-2 lg:col-span-1">
                <IconTile icon={Icon.tag} label={t('results.totalSold')} footnote={t('results.dayAvg', { price: formatPrice(overall.avg) })}>
                  <TileValue>{formatKg(overall.sold)}</TileValue>
                </IconTile>
              </div>
            </div>
          </div>

          <Section
            icon={Icon.bars}
            title={mode === 'day' ? t('cmp.chartDay', { date: formatDate(date) }) : t('cmp.chartRange', { n: Math.min(TREND_LINES, summaries.length) })}
          >
            <div className="p-3">
              <EChart
                option={chartOption}
                height={mode === 'day' ? Math.max(narrow ? 90 : 160, summaries.length * (narrow ? 52 : 44)) : 360}
                ariaLabel={mode === 'day' ? t('cmp.chartDayAria') : t('cmp.chartRangeAria')}
              />
            </div>
          </Section>

          <Section
            icon={Icon.trophy}
            title={t('cmp.leaderboard')}
            actions={
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-muted">
                  {t('results.sortBy')}
                  <select className="input h-7 py-0 text-xs" value={sortKey} onChange={(e) => update({ sort: e.target.value === 'avg-desc' ? '' : e.target.value })}>
                    {SORTS.map((s) => (
                      <option key={s.key} value={s.key}>{t(s.label)}</option>
                    ))}
                  </select>
                </label>
                <Link to={resultsLink} className="btn-link">
                  {t('cmp.sourceRecords')} →
                </Link>
              </div>
            }
          >
            {/* Table for tablets and desktops */}
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th className="w-12">{t('cmp.rank')}</th>
                    <th>{t('col.auctioneer')}</th>
                    <th className="num">{t('col.auctions')}</th>
                    <th className="w-48">{t('col.avg')}</th>
                    <th className="num">{t('col.max')}</th>
                    <th className="num">{t('col.min')}</th>
                    <th className="w-40">{t('col.qtySold')}</th>
                    <th className="num">{t('col.lots')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((s) => {
                    const rank = rankOf.get(s.auctioneer);
                    return (
                      <tr key={s.auctioneer}>
                        <td>{rank ? <Medal rank={rank} /> : <span className="text-muted">—</span>}</td>
                        <td className="max-w-72">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={s.auctioneer} />
                            <div className="min-w-0">
                              <div className="truncate text-ink" title={s.auctioneer}>{s.auctioneer}</div>
                              {mode === 'range' && <div className="text-[11px] text-muted tabular-nums">{formatDate(s.lastDate)}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="num">{formatInt(s.sessions)}</td>
                        <td>
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-medium tabular-nums ${rank === 1 ? 'text-accent' : 'text-ink'}`}>{formatPrice(s.avg)}</span>
                          </div>
                          <div className="mt-1">
                            <MeterBar pct={avgBar(s.avg)} tone={rank === 1 ? 'accent' : 'muted'} />
                          </div>
                        </td>
                        <td className="num">{formatPrice(s.max)}</td>
                        <td className="num">{formatPrice(s.min)}</td>
                        <td>
                          <div className="flex justify-between gap-2 text-[13px] tabular-nums">
                            <span>{formatKg(s.sold)}</span>
                          </div>
                          <div className="mt-1">
                            <MeterBar pct={share(s)} tone="leaf" />
                          </div>
                          <div className="mt-0.5 text-[11px] text-muted">{t('cmp.share', { pct: share(s).toFixed(1) })}</div>
                        </td>
                        <td className="num">{formatInt(s.lots)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Card list for phones */}
            <ul className="divide-y divide-line md:hidden">
              {sorted.map((s) => {
                const rank = rankOf.get(s.auctioneer);
                return (
                  <li key={s.auctioneer} className="space-y-3 px-4 py-3.5">
                    <div className="flex items-start gap-3">
                      {rank ? <Medal rank={rank} /> : null}
                      <Avatar name={s.auctioneer} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-ink">{s.auctioneer}</div>
                        <div className="text-[11px] text-muted">{tn('common.auctions', s.sessions)}</div>
                      </div>
                      <div className={`shrink-0 text-[15px] font-medium tabular-nums ${rank === 1 ? 'text-accent' : 'text-ink'}`}>{formatPrice(s.avg)}</div>
                    </div>
                    <MeterBar pct={avgBar(s.avg)} tone={rank === 1 ? 'accent' : 'muted'} />
                    <div className="flex justify-between gap-2 text-[11px] text-muted tabular-nums">
                      <span>
                        {formatPrice(s.min, false)} – {formatPrice(s.max, false)}
                      </span>
                      <span>
                        {formatKg(s.sold)} · {t('cmp.share', { pct: share(s).toFixed(1) })}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      )}
    </>
  );
}
