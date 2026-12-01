import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { lastCheckedAt, useAuctionData } from '../data/DataProvider';
import { t, tn } from '../i18n';
import { aggregateByPeriod, daysBefore, filterRecords, latestComparison, percentChange, weekSummary } from '../lib/analytics';
import { signedPct, toneOfChange, tooltipCard, verticalGradient, withAlpha } from '../lib/chartKit';
import { formatDate, formatDateTimeIst, formatKg, formatPrice, formatWeekday } from '../lib/format';
import { AXIS, CHART_COLORS, EChart } from '../components/EChart';
import { LiveAuctions } from '../components/LiveAuctions';
import { MarketHero } from '../components/MarketHero';
import { PriceAlertCard } from '../components/PriceAlert';
import { SellingCalculator } from '../components/SellingCalculator';
import { ShareActions } from '../components/ShareActions';
import { InstallCard } from '../pwa';
import { Watchlist } from '../components/Watchlist';
import { WeekSummaryPanel } from '../components/WeekSummaryPanel';
import { EmptyState, PageHeader, PublishedBadge, Section } from '../components/ui';

const TREND_DAYS = 90;

export default function Dashboard() {
  const data = useAuctionData();
  const comparison = useMemo(() => latestComparison(data.valid), [data.valid]);
  const week = useMemo(() => weekSummary(data.valid), [data.valid]);

  const latestDate = comparison?.latest.key;
  const sessions = useMemo(
    () => (latestDate ? filterRecords(data.valid, { from: latestDate, to: latestDate }).sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0)) : []),
    [data.valid, latestDate],
  );

  const trend = useMemo(() => {
    if (!latestDate) return [];
    return aggregateByPeriod(filterRecords(data.valid, { from: daysBefore(latestDate, TREND_DAYS) }), 'day');
  }, [data.valid, latestDate]);

  const trendOption = useMemo(() => {
    const accent = CHART_COLORS.avg;
    const changes = trend.map((d, i) => percentChange(d.avg, trend[i - 1]?.avg ?? null));
    const lastIndex = trend.length - 1;
    const lastAvg = trend[lastIndex]?.avg ?? null;
    return {
      grid: { left: 52, right: 16, top: 32, bottom: 24 },
      tooltip: {
        trigger: 'axis',
        padding: [10, 12],
        axisPointer: { type: 'line', lineStyle: { color: CHART_COLORS.muted, type: 'dashed', width: 1 } },
        formatter: (items: Array<{ dataIndex: number }>) => {
          const i = items[0]?.dataIndex ?? 0;
          const d = trend[i];
          if (!d) return '';
          const change = changes[i] ?? null;
          return tooltipCard(
            `${formatDate(d.key)} · ${formatWeekday(d.key)}`,
            [
              { label: t('col.avg'), value: formatPrice(d.avg), dot: accent, strong: true },
              ...(change === null ? [] : [{ label: t('chart.vsPrev'), value: signedPct(change), tone: toneOfChange(change) }]),
              { label: t('col.max'), value: formatPrice(d.max), dot: CHART_COLORS.max },
              { label: t('col.qtySold'), value: formatKg(d.sold) },
            ],
            tn('common.auctions', d.sessions),
          );
        },
      },
      legend: { top: 0, right: 0 },
      xAxis: { type: 'category', data: trend.map((d) => formatDate(d.key)), boundaryGap: false, ...AXIS.category },
      yAxis: { type: 'value', scale: true, ...AXIS.value, axisLabel: { ...AXIS.value.axisLabel, formatter: (v: number) => `₹${v.toLocaleString('en-IN')}` } },
      series: [
        {
          name: t('chart.avg'),
          type: 'line',
          smooth: 0.25,
          z: 5,
          data: trend.map((d) => (d.avg === null ? null : +d.avg.toFixed(2))),
          color: accent,
          showSymbol: false,
          symbolSize: 7,
          lineStyle: { width: 2.25, shadowColor: withAlpha(accent, 0.35), shadowBlur: 8, shadowOffsetY: 4 },
          areaStyle: { color: verticalGradient(accent, 0.24) },
          markPoint:
            lastAvg === null
              ? undefined
              : {
                  data: [
                    {
                      coord: [lastIndex, +lastAvg.toFixed(2)],
                      value: formatPrice(lastAvg, false),
                      symbol: 'roundRect',
                      symbolSize: [62, 20],
                      symbolOffset: [-24, -20],
                      itemStyle: { color: accent },
                      label: { color: '#ffffff', fontSize: 10, fontWeight: 600 },
                    },
                  ],
                },
        },
        {
          name: t('chart.max'),
          type: 'line',
          smooth: 0.25,
          data: trend.map((d) => d.max),
          color: CHART_COLORS.max,
          showSymbol: false,
          lineStyle: { width: 1, type: 'dashed', opacity: 0.8 },
        },
      ],
    };
  }, [trend]);

  if (!comparison) {
    return (
      <>
        <PageHeader title={t('dash.title')} />
        <div className="card">
          <EmptyState>{t('dash.empty')}</EmptyState>
        </div>
      </>
    );
  }

  const { latest } = comparison;
  const recordsLink = `/results?from=${latest.key}&to=${latest.key}`;

  return (
    <>
      <PageHeader
        title={t('dash.title')}
        subtitle={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              {t('dash.latestAuction')}: <span className="text-ink">{formatDate(latest.key)}</span>
            </span>
            <PublishedBadge />
          </div>
        }
        actions={
          <>
            <ShareActions comparison={comparison} sessions={sessions} />
            <Link to={recordsLink} className="btn">
              {t('dash.viewRecords', { n: latest.sessions })}
            </Link>
          </>
        }
      />

      <InstallCard />
      <MarketHero comparison={comparison} trend={trend} sessions={sessions} updatedAt={data.lastChangedAt} />

      <div className="mt-6">
        <LiveAuctions />
      </div>

      <div className="mt-6">
        <SellingCalculator date={latest.key} avg={latest.avg} weekAvg={week?.thisWeek.avg ?? null} high={latest.max} low={latest.min} />
      </div>

      <div className="mt-6">
        <PriceAlertCard />
      </div>

      {week && (
        <div className="mt-6">
          <WeekSummaryPanel summary={week} />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-3">
          <Section
            title={t('dash.trend', { n: TREND_DAYS })}
            actions={
              <Link to="/history" className="btn-link">
                {t('dash.fullHistory')} →
              </Link>
            }
          >
            <div className="p-3">
              <EChart option={trendOption} height={300} ariaLabel={t('dash.trend', { n: TREND_DAYS })} />
            </div>
          </Section>
        </div>

        <div className="min-w-0 xl:col-span-2">
          <Section
            title={t('dash.sessionsOn', { date: formatDate(latest.key) })}
            actions={
              <Link to={`/auctioneers?date=${latest.key}`} className="btn-link">
                {t('dash.compare')} →
              </Link>
            }
          >
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('col.auctioneer')}</th>
                    <th className="num">{t('col.avg')}</th>
                    <th className="num">{t('col.max')}</th>
                    <th className="num">{t('col.sold')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((r) => (
                    <tr key={r.id}>
                      <td className="max-w-56 truncate" title={r.auctioneer}>{r.auctioneer}</td>
                      <td className="num">{formatPrice(r.avg)}</td>
                      <td className="num">{formatPrice(r.max)}</td>
                      <td className="num">{formatKg(r.sold)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </div>
      </div>

      {/* On small screens the sidebar watchlist is hidden, so show it here instead. */}
      <div className="card mt-6 overflow-hidden lg:hidden">
        <h2 className="border-b border-line px-4 py-2.5 text-[13px] font-medium text-ink">{t('watch.title')}</h2>
        <Watchlist />
      </div>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        {t('dash.footnote', { checked: formatDateTimeIst(lastCheckedAt(data)), changed: formatDateTimeIst(data.lastChangedAt) })}
      </p>
    </>
  );
}
