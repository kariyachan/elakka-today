import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuctionData } from '../data/DataProvider';
import { t, tn, type MessageKey } from '../i18n';
import { aggregateByPeriod, daysBefore, filterRecords, monthlyByYear, percentChange, totals, type Aggregate, type Period } from '../lib/analytics';
import { signedPct, toneOfChange, tooltipCard, verticalGradient, withAlpha } from '../lib/chartKit';
import { downloadCsv, toCsv } from '../lib/csv';
import { formatDate, formatKg, formatPrice, monthName } from '../lib/format';
import { AXIS, CHART_COLORS, EChart } from '../components/EChart';
import { FilterBar } from '../components/FilterBar';
import { Icon } from '../components/icons';
import { Sparkline } from '../components/Sparkline';
import { ChangePill, EmptyState, IconTile, PageHeader, Pagination, PublishedBadge, RangeTrack, Section, TileValue, toneClass, Toolbar } from '../components/ui';

const PERIODS: Array<{ value: Period; label: MessageKey }> = [
  { value: 'day', label: 'period.day' },
  { value: 'week', label: 'period.week' },
  { value: 'month', label: 'period.month' },
  { value: 'quarter', label: 'period.quarter' },
  { value: 'year', label: 'period.year' },
];
const RANGES: Array<{ label: MessageKey; days: number }> = [
  { label: 'range.3m', days: 91 },
  { label: 'range.1y', days: 365 },
  { label: 'range.3y', days: 365 * 3 },
  { label: 'range.5y', days: 365 * 5 },
];
const ALL_FROM = '2014-01-01';
const PAGE_SIZE = 20;

function isPeriod(v: string | null): v is Period {
  return PERIODS.some((p) => p.value === v);
}

function rangeExtreme(rows: Aggregate[], pick: 'max' | 'min'): { value: number | null; at: string | null } {
  let best: Aggregate | null = null;
  for (const r of rows) {
    const v = r[pick];
    if (v === null) continue;
    const current = best?.[pick] ?? null;
    if (current === null || (pick === 'max' ? v > current : v < current)) best = r;
  }
  return { value: best?.[pick] ?? null, at: best?.label ?? null };
}

const thousands = (v: number) => v.toLocaleString('en-IN');

/** Small on/off chip for chart layers. */
function ChartChip({ on, swatch, onClick, children }: Readonly<{ on: boolean; swatch: ReactNode; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${on ? 'border-line-strong bg-surface text-ink shadow-sm' : 'border-transparent text-muted opacity-70 hover:bg-hover'}`}
    >
      {swatch}
      {children}
    </button>
  );
}

export default function History() {
  const data = useAuctionData();
  const [params, setParams] = useSearchParams();
  const latest = data.valid[0]?.date ?? '';
  const periodParam = params.get('period');
  const period: Period = isPeriod(periodParam) ? periodParam : 'month';
  const from = params.get('from') ?? daysBefore(latest, 365 * 3);
  const to = params.get('to') ?? '';
  const auctioneer = params.get('auctioneer') ?? '';
  const [page, setPage] = useState(1);
  const periodName = t(PERIODS.find((p) => p.value === period)?.label ?? 'period.month');

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
    setPage(1);
  };

  const records = useMemo(() => filterRecords(data.valid, { from, to, auctioneer }), [data.valid, from, to, auctioneer]);
  const series = useMemo(() => aggregateByPeriod(records, period), [records, period]);
  const overall = useMemo(() => totals(records), [records]);
  const high = useMemo(() => rangeExtreme(series, 'max'), [series]);
  const low = useMemo(() => rangeExtreme(series, 'min'), [series]);
  const first = series[0];
  const last = series.at(-1);
  const movement = percentChange(last?.avg ?? null, first?.avg ?? null);

  const showBand = params.get('band') !== '0';
  const showVolume = params.get('vol') !== '0';

  const trendOption = useMemo(() => {
    const accent = CHART_COLORS.avg;
    const changes = series.map((p, i) => percentChange(p.avg, series[i - 1]?.avg ?? null));
    const lastIndex = series.length - 1;
    const lastAvg = series[lastIndex]?.avg ?? null;
    const moveColour = (c: number | null) => {
      if (c !== null && c > 0) return withAlpha(CHART_COLORS.up, 0.22);
      if (c !== null && c < 0) return withAlpha(CHART_COLORS.down, 0.22);
      return CHART_COLORS.volume;
    };
    // Volume sits in the bottom third so it supports the price line rather than competing with it.
    const maxTonnes = Math.max(0, ...series.map((p) => p.sold / 1000));
    const legend = [t('chart.avg'), ...(showBand ? [t('chart.range')] : []), ...(showVolume ? [t('chart.sold')] : [])];

    return {
      grid: { left: 56, right: showVolume ? 52 : 24, top: 44, bottom: 68 },
      tooltip: {
        trigger: 'axis',
        padding: [10, 12],
        axisPointer: { type: 'line', lineStyle: { color: CHART_COLORS.muted, type: 'dashed', width: 1 } },
        formatter: (items: Array<{ dataIndex: number }>) => {
          const i = items[0]?.dataIndex ?? 0;
          const p = series[i];
          if (!p) return '';
          const change = changes[i] ?? null;
          return tooltipCard(
            p.label,
            [
              { label: t('col.avg'), value: formatPrice(p.avg), dot: accent, strong: true },
              ...(change === null ? [] : [{ label: t('chart.vsPrev'), value: signedPct(change), tone: toneOfChange(change) }]),
              { label: t('col.spread'), value: `${formatPrice(p.min, false)} – ${formatPrice(p.max, false)}` },
              { label: t('col.qtySold'), value: formatKg(p.sold) },
            ],
            tn('common.auctions', p.sessions),
          );
        },
      },
      // One scrollable row, so long (e.g. Malayalam) labels never wrap over the plot on phones.
      legend: { type: 'scroll', top: 0, left: 0, right: 0, data: legend },
      xAxis: { type: 'category', data: series.map((p) => p.label), boundaryGap: showVolume, ...AXIS.category },
      yAxis: [
        {
          type: 'value',
          // Start just below the lowest value instead of at ₹0, so the price line keeps its shape.
          min: (v: { min: number }) => Math.max(0, Math.floor((v.min * 0.9) / 500) * 500),
          ...AXIS.value,
          axisLabel: { ...AXIS.value.axisLabel, formatter: (v: number) => `₹${thousands(v)}` },
        },
        { type: 'value', show: showVolume, max: maxTonnes > 0 ? Math.ceil(maxTonnes * 3) : undefined, splitLine: { show: false }, axisLabel: { ...AXIS.value.axisLabel, formatter: (v: number) => `${thousands(v)} t` } },
      ],
      dataZoom: [
        // Ctrl + wheel zooms; a plain wheel keeps scrolling the page. Drag pans; the slider below also zooms.
        { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, moveOnMouseMove: true },
        {
          type: 'slider',
          height: 20,
          bottom: 10,
          showDetail: false,
          borderColor: 'transparent',
          backgroundColor: withAlpha(accent, 0.04),
          fillerColor: withAlpha(accent, 0.14),
          dataBackground: { lineStyle: { color: withAlpha(accent, 0.45), width: 1 }, areaStyle: { color: withAlpha(accent, 0.1) } },
          selectedDataBackground: { lineStyle: { color: accent, width: 1 }, areaStyle: { color: withAlpha(accent, 0.2) } },
          handleStyle: { color: CHART_COLORS.surface, borderColor: accent },
          moveHandleSize: 0,
        },
      ],
      series: [
        ...(showVolume
          ? [
              {
                name: t('chart.sold'),
                type: 'bar',
                yAxisIndex: 1,
                barMaxWidth: 14,
                color: CHART_COLORS.volume,
                data: series.map((p, i) => ({ value: +(p.sold / 1000).toFixed(1), itemStyle: { color: moveColour(changes[i] ?? null), borderRadius: [2, 2, 0, 0] } })),
              },
            ]
          : []),
        ...(showBand
          ? [
              // Invisible base at the minimum; the band series stacks (max − min) on top of it.
              { name: 'band-base', type: 'line', stack: 'band', data: series.map((p) => p.min), symbol: 'none', silent: true, lineStyle: { opacity: 0 }, tooltip: { show: false } },
              {
                name: t('chart.range'),
                type: 'line',
                stack: 'band',
                data: series.map((p) => (p.max !== null && p.min !== null ? p.max - p.min : null)),
                symbol: 'none',
                silent: true,
                color: withAlpha(accent, 0.4),
                lineStyle: { opacity: 0 },
                areaStyle: { color: withAlpha(accent, 0.1) },
              },
            ]
          : []),
        {
          name: t('chart.avg'),
          type: 'line',
          smooth: 0.25,
          z: 5,
          data: series.map((p) => (p.avg === null ? null : +p.avg.toFixed(2))),
          color: accent,
          showSymbol: false,
          symbolSize: 7,
          lineStyle: { width: 2.25, shadowColor: withAlpha(accent, 0.35), shadowBlur: 8, shadowOffsetY: 4 },
          areaStyle: { color: verticalGradient(accent, showBand ? 0.12 : 0.24) },
          markLine:
            overall.avg === null
              ? undefined
              : {
                  symbol: 'none',
                  silent: true,
                  lineStyle: { color: withAlpha(accent, 0.55), type: 'dashed', width: 1 },
                  label: { position: 'insideStartTop', color: accent, fontSize: 10, formatter: t('chart.periodAvg', { price: formatPrice(overall.avg, false) }) },
                  data: [{ yAxis: +overall.avg.toFixed(2) }],
                },
          markPoint: {
            data: [
              { type: 'max', symbol: 'circle', symbolSize: 8, itemStyle: { color: CHART_COLORS.up, borderColor: CHART_COLORS.surface, borderWidth: 2 }, label: { show: true, position: 'top', distance: 6, color: CHART_COLORS.up, fontSize: 10, formatter: (p: { value: number }) => formatPrice(p.value, false) } },
              { type: 'min', symbol: 'circle', symbolSize: 8, itemStyle: { color: CHART_COLORS.down, borderColor: CHART_COLORS.surface, borderWidth: 2 }, label: { show: true, position: 'bottom', distance: 6, color: CHART_COLORS.down, fontSize: 10, formatter: (p: { value: number }) => formatPrice(p.value, false) } },
              ...(lastAvg === null
                ? []
                : [
                    {
                      coord: [lastIndex, +lastAvg.toFixed(2)],
                      value: formatPrice(lastAvg, false),
                      symbol: 'roundRect',
                      symbolSize: [62, 20],
                      symbolOffset: [0, -20],
                      itemStyle: { color: accent },
                      label: { color: '#ffffff', fontSize: 10, fontWeight: 600 },
                    },
                  ]),
            ],
          },
        },
      ],
    };
  }, [series, showBand, showVolume, overall.avg]);

  // Year-over-year: all dates (filtered by auctioneer only), latest two years shown by default.
  const yoy = useMemo(() => monthlyByYear(filterRecords(data.valid, { auctioneer })), [data.valid, auctioneer]);
  const years = useMemo(() => [...yoy.keys()].sort((a, b) => b - a), [yoy]);
  const [yoyYears, setYoyYears] = useState<number[] | null>(null);
  const shownYears = useMemo(() => [...(yoyYears ?? years.slice(0, 2))].sort((a, b) => b - a), [yoyYears, years]);
  const yearColour = useMemo(() => new Map(shownYears.map((y, i) => [y, CHART_COLORS.series[i % CHART_COLORS.series.length] ?? CHART_COLORS.avg])), [shownYears]);

  const yoyOption = useMemo(() => {
    const leadYear = shownYears[0];
    const leadValues = leadYear === undefined ? [] : (yoy.get(leadYear) ?? []);
    return {
      grid: { left: 56, right: 48, top: 20, bottom: 28 },
      legend: { show: false },
      tooltip: {
        trigger: 'axis',
        padding: [10, 12],
        axisPointer: { type: 'line', lineStyle: { color: CHART_COLORS.muted, type: 'dashed', width: 1 } },
        formatter: (items: Array<{ dataIndex: number }>) => {
          const m = items[0]?.dataIndex ?? 0;
          const lead = leadValues[m] ?? null;
          const rows = shownYears.map((y, i) => {
            const v = yoy.get(y)?.[m] ?? null;
            // Each earlier year relative to the lead (latest) year, matching the "vs {year}" footer.
            const diff = i === 0 || lead === null ? null : percentChange(v, lead);
            return { label: String(y), value: formatPrice(v, false) + (diff === null ? '' : `  ${signedPct(diff)}`), dot: yearColour.get(y), strong: i === 0, tone: i === 0 ? undefined : toneOfChange(diff) };
          });
          return tooltipCard(monthName(m + 1), rows, leadYear === undefined || shownYears.length < 2 ? undefined : t('chart.vsYear', { year: String(leadYear) }));
        },
      },
      xAxis: { type: 'category', data: Array.from({ length: 12 }, (_, i) => monthName(i + 1)), boundaryGap: false, ...AXIS.category },
      yAxis: { type: 'value', scale: true, ...AXIS.value, axisLabel: { ...AXIS.value.axisLabel, formatter: (v: number) => `₹${thousands(v)}` } },
      series: shownYears.map((y, i) => {
        const colour = yearColour.get(y) ?? CHART_COLORS.avg;
        return {
          name: String(y),
          type: 'line',
          smooth: 0.3,
          z: 10 - i,
          data: (yoy.get(y) ?? []).map((v) => (v === null ? null : +v.toFixed(2))),
          color: colour,
          symbol: 'circle',
          symbolSize: i === 0 ? 6 : 4,
          showSymbol: i === 0,
          lineStyle: { width: i === 0 ? 2.5 : 1.5, opacity: i === 0 ? 1 : 0.75 },
          areaStyle: i === 0 ? { color: verticalGradient(colour, 0.18) } : undefined,
          endLabel: { show: true, formatter: String(y), color: colour, fontSize: 10, fontWeight: i === 0 ? 600 : 400 },
          emphasis: { focus: 'series' },
        };
      }),
    };
  }, [yoy, shownYears, yearColour]);

  const tableRows = useMemo(() => series.map((s, i) => ({ ...s, change: percentChange(s.avg, series[i - 1]?.avg ?? null) })).reverse(), [series]);
  const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  // CSV headers stay in English so exported files are consistent for spreadsheets and other tools.
  const exportCsv = () => {
    const csv = toCsv(
      ['Period', 'From', 'To', 'Auctions', 'Weighted avg (₹/kg)', 'Max (₹/kg)', 'Min (₹/kg)', 'Qty sold (kg)', 'Change vs previous period (%)'],
      tableRows.map((r) => [r.key, formatDate(r.start), formatDate(r.end), r.sessions, r.avg?.toFixed(2), r.max, r.min, r.sold.toFixed(1), r.change?.toFixed(2)]),
      [`Source: ${data.source.name}, ${data.source.url}. ${auctioneer || 'All auctioneers'}. Published auction results, not live bidding.`],
    );
    downloadCsv(`cardamom-${period}-prices.csv`, csv);
  };

  const activeRange = (days: number) => to === '' && from === daysBefore(latest, days);

  return (
    <>
      <PageHeader
        title={t('hist.title')}
        subtitle={<PublishedBadge />}
        actions={
          <button type="button" className="btn" onClick={exportCsv} disabled={series.length === 0}>
            {t('common.exportCsv')}
          </button>
        }
      />

      <Toolbar>
      <FilterBar
        bare
        from={from}
        to={to}
        auctioneer={auctioneer}
        auctioneers={data.auctioneers}
        onChange={(k, v) => update({ [k]: v })}
        onClear={() => {
          setParams({ period, from: ALL_FROM }, { replace: true });
          setPage(1);
        }}
        extra={
          <>
            <div>
              <label htmlFor="h-period" className="label">{t('hist.period')}</label>
              <select id="h-period" className="input" value={period} onChange={(e) => update({ period: e.target.value })}>
                {PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>{t(p.label)}</option>
                ))}
              </select>
            </div>
            <div className="segmented flex-wrap">
              {RANGES.map((r) => (
                <button key={r.label} type="button" aria-pressed={activeRange(r.days)} onClick={() => update({ from: daysBefore(latest, r.days), to: '' })}>
                  {t(r.label)}
                </button>
              ))}
              <button type="button" aria-pressed={to === '' && from === ALL_FROM} onClick={() => update({ from: ALL_FROM, to: '' })}>
                {t('range.all')}
              </button>
            </div>
          </>
        }
      />
      </Toolbar>

      {series.length === 0 ? (
        <div className="card">
          <EmptyState>{t('hist.empty')}</EmptyState>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 lg:grid-cols-3">
            <section className="card relative overflow-hidden lg:col-span-2" aria-label={t('hist.overview')}>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-surface to-surface opacity-70" aria-hidden />
              <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent via-accent/50 to-transparent" aria-hidden />
              <div className="relative grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end">
                <div className="min-w-0">
                  <div className="text-xs text-muted">{t('hist.weightedAvg')}</div>
                  <div className="mt-1.5 text-[34px] leading-none font-light tracking-tight text-ink tabular-nums">{formatPrice(overall.avg)}</div>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    {movement !== null && <ChangePill value={movement}>{Math.abs(movement).toFixed(2)}%</ChangePill>}
                    {first && last && (
                      <span className="text-muted">
                        {first.label} → {last.label}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] text-muted">{t('hist.results', { n: records.length.toLocaleString('en-IN') })}</p>
                </div>
                <div className="min-w-0">
                  <div className="mb-1 text-xs text-muted">{t('hist.movement')}</div>
                  <Sparkline
                    values={series.map((p) => p.avg)}
                    className={`h-16 w-full ${toneClass(movement) || 'text-accent'}`}
                    ariaLabel={t('hist.trendAria', { period: periodName })}
                  />
                </div>
              </div>
              {low.value !== null && high.value !== null && (
                <div className="relative border-t border-line px-5 py-4">
                  <div className="mb-2 text-xs text-muted">{t('hist.periodRange')}</div>
                  <RangeTrack ratio={overall.avg !== null && high.value > low.value ? (overall.avg - low.value) / (high.value - low.value) : null} />
                  <div className="mt-2 flex justify-between text-xs tabular-nums">
                    <span className="text-ink">{formatPrice(low.value, false)}</span>
                    <span className="text-accent">{formatPrice(overall.avg, false)}</span>
                    <span className="text-ink">{formatPrice(high.value, false)}</span>
                  </div>
                </div>
              )}
            </section>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
              <IconTile icon={Icon.arrowUp} label={t('hist.highest')} footnote={high.at ?? undefined}>
                <TileValue>{formatPrice(high.value)}</TileValue>
              </IconTile>
              <IconTile icon={Icon.arrowDown} label={t('hist.lowest')} footnote={low.at ?? undefined}>
                <TileValue>{formatPrice(low.value)}</TileValue>
              </IconTile>
              <div className="col-span-2 lg:col-span-1">
                <IconTile icon={Icon.tag} label={t('results.totalSold')}>
                  <TileValue>{formatKg(overall.sold)}</TileValue>
                </IconTile>
              </div>
            </div>
          </div>

          <Section
            icon={Icon.trend}
            title={t('hist.trend', { period: periodName })}
            actions={
              <div className="flex flex-wrap gap-1.5">
                <ChartChip on={showBand} swatch={<span className="h-2.5 w-3.5 rounded-[2px] bg-accent/25" />} onClick={() => update({ band: showBand ? '0' : '' })}>
                  {t('chart.toggleBand')}
                </ChartChip>
                <ChartChip on={showVolume} swatch={<span className="flex h-2.5 items-end gap-px"><span className="h-1.5 w-1 bg-up/50" /><span className="h-2.5 w-1 bg-down/50" /><span className="h-2 w-1 bg-up/50" /></span>} onClick={() => update({ vol: showVolume ? '0' : '' })}>
                  {t('chart.toggleVolume')}
                </ChartChip>
              </div>
            }
          >
            <div className="p-3">
              <EChart option={trendOption} height={400} ariaLabel={t('hist.trendAria', { period: periodName })} />
            </div>
          </Section>

          <Section
            icon={Icon.calendar}
            title={t('hist.yoy')}
            actions={
              <div className="flex flex-wrap gap-1">
                {years.map((y) => {
                  const on = shownYears.includes(y);
                  const colour = yearColour.get(y);
                  return (
                    <button
                      key={y}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setYoyYears(on ? shownYears.filter((x) => x !== y) : [...shownYears, y])}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] tabular-nums transition-colors ${on ? 'border-line-strong bg-surface text-ink shadow-sm' : 'border-transparent text-muted hover:bg-hover'}`}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: on ? colour : 'var(--color-faint)' }} />
                      {y}
                    </button>
                  );
                })}
              </div>
            }
          >
            <div className="p-3">
              <EChart option={yoyOption} height={320} ariaLabel={t('hist.yoyAria')} />
            </div>
          </Section>

          <Section icon={Icon.table} title={t('hist.figures', { period: periodName })}>
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('col.period')}</th>
                    <th className="num">{t('col.auctions')}</th>
                    <th className="num">{t('col.avg')}</th>
                    <th className="num">{t('col.change')}</th>
                    <th className="num">{t('col.max')}</th>
                    <th className="num">{t('col.min')}</th>
                    <th className="num">{t('col.qtySold')}</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((r) => (
                    <tr key={r.key}>
                      <td>{r.label}</td>
                      <td className="num">{r.sessions}</td>
                      <td className="num font-medium">{formatPrice(r.avg)}</td>
                      <td className="num">
                        {r.change === null ? <span className="text-muted">—</span> : <ChangePill value={r.change}>{Math.abs(r.change).toFixed(2)}%</ChangePill>}
                      </td>
                      <td className="num">{formatPrice(r.max)}</td>
                      <td className="num">{formatPrice(r.min)}</td>
                      <td className="num">{formatKg(r.sold)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line md:hidden">
              {tableRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((r) => (
                <li key={r.key} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-ink">{r.label}</div>
                      <div className="text-[11px] text-muted">{tn('common.auctions', r.sessions)}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[15px] font-medium text-ink tabular-nums">{formatPrice(r.avg)}</div>
                      {r.change !== null && <ChangePill value={r.change}>{Math.abs(r.change).toFixed(2)}%</ChangePill>}
                    </div>
                  </div>
                  <div className="flex justify-between text-[11px] text-muted tabular-nums">
                    <span>
                      {formatPrice(r.min, false)} – {formatPrice(r.max, false)}
                    </span>
                    <span>{formatKg(r.sold)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="border-t border-line">
              <Pagination page={currentPage} pageCount={pageCount} total={tableRows.length} onPage={setPage} />
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
