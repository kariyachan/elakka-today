import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { isValid, useAuctionData } from '../data/DataProvider';
import type { AuctionRecord } from '../data/types';
import { t, tn, type MessageKey } from '../i18n';
import { daysBefore, filterRecords, groupBy, percentChange, previousSessionAvg, totals, type Totals } from '../lib/analytics';
import { downloadCsv, toCsv } from '../lib/csv';
import { formatDate, formatInt, formatKg, formatPrice, formatWeekday } from '../lib/format';
import { FilterBar } from '../components/FilterBar';
import { arrowOf, Avatar, EmptyState, IconTile, PageHeader, Pagination, PublishedBadge, RangeTrack, StatusPill, TileValue, toneClass } from '../components/ui';

const PAGE_SIZE = 25;

type SortKey = 'date-desc' | 'date-asc' | 'avg-desc' | 'avg-asc' | 'max-desc' | 'sold-desc' | 'name';
const SORTS: Array<{ key: SortKey; label: MessageKey }> = [
  { key: 'date-desc', label: 'sort.newest' },
  { key: 'date-asc', label: 'sort.oldest' },
  { key: 'avg-desc', label: 'sort.avgHigh' },
  { key: 'avg-asc', label: 'sort.avgLow' },
  { key: 'max-desc', label: 'sort.maxHigh' },
  { key: 'sold-desc', label: 'sort.sold' },
  { key: 'name', label: 'sort.name' },
];

function isSortKey(v: string | null): v is SortKey {
  return SORTS.some((s) => s.key === v);
}

/** Numeric compare with unavailable values always last. */
function byNumber(a: number | null, b: number | null, dir: 1 | -1): number {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return dir * (a - b);
}

function sortRecords(rows: AuctionRecord[], key: SortKey): AuctionRecord[] {
  const byDate = (a: AuctionRecord, b: AuctionRecord) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id);
  const sorters: Record<SortKey, (a: AuctionRecord, b: AuctionRecord) => number> = {
    'date-desc': (a, b) => byDate(b, a),
    'date-asc': byDate,
    'avg-desc': (a, b) => byNumber(a.avg, b.avg, -1) || byDate(b, a),
    'avg-asc': (a, b) => byNumber(a.avg, b.avg, 1) || byDate(b, a),
    'max-desc': (a, b) => byNumber(a.max, b.max, -1) || byDate(b, a),
    'sold-desc': (a, b) => byNumber(a.sold, b.sold, -1) || byDate(b, a),
    name: (a, b) => a.auctioneer.localeCompare(b.auctioneer) || byDate(b, a),
  };
  return [...rows].sort(sorters[key]);
}

// --- Row pieces -------------------------------------------------------------

function Spread({ r, wide = false }: Readonly<{ r: AuctionRecord; wide?: boolean }>) {
  if (r.max === null || r.avg === null) return <span className="text-xs text-muted">{t('common.unavailable')}</span>;
  const min = r.min;
  const ratio = min !== null && r.max > min ? (r.avg - min) / (r.max - min) : null;
  return (
    <div className={wide ? 'w-full' : 'w-32'}>
      <RangeTrack
        ratio={ratio}
        ariaLabel={t('results.spreadAria', { min: formatPrice(min, false), max: formatPrice(r.max, false), avg: formatPrice(r.avg, false) })}
      />
      <div className="mt-1 flex justify-between gap-2 text-[11px] text-muted tabular-nums">
        <span className={min === null ? 'italic' : undefined}>{min === null ? '—' : formatPrice(min, false)}</span>
        <span>{formatPrice(r.max, false)}</span>
      </div>
    </div>
  );
}

function Change({ value }: Readonly<{ value: number | null }>) {
  if (value === null) return <span className="text-[11px] text-faint">—</span>;
  return (
    <span className={`text-[11px] tabular-nums ${toneClass(value) || 'text-muted'}`}>
      {arrowOf(value)} {Math.abs(value).toFixed(2)}%
    </span>
  );
}

function soldShare(r: AuctionRecord): number | null {
  return r.sold !== null && r.arrived !== null && r.arrived > 0 ? (r.sold / r.arrived) * 100 : null;
}

function RecordMeta({ r }: Readonly<{ r: AuctionRecord }>) {
  return (
    <span className="flex items-center gap-1.5" title={r.issues.join('\n') || undefined}>
      <span className="text-[11px] text-muted tabular-nums">#{r.id}</span>
      {r.status !== 'ok' && <StatusPill status={r.status} />}
    </span>
  );
}

/** Date heading shown above each day's results when sorted by date. */
function DayHeading({ date, day }: Readonly<{ date: string; day: Totals | undefined }>) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <span>
        <span className="text-[13px] font-medium text-ink tabular-nums">{formatDate(date)}</span>
        <span className="ml-2 text-xs text-muted">{formatWeekday(date)}</span>
      </span>
      {day && (
        <span className="text-xs text-muted">
          {tn('common.auctions', day.sessions)} · <span className="text-accent">{t('results.dayAvg', { price: formatPrice(day.avg) })}</span>
        </span>
      )}
    </div>
  );
}

// --- Icons --------------------------------------------------------------------

const ICON = 'h-4 w-4';
const icons = {
  records: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
  ),
  avg: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M7 5h10M7 9h10M13 9c0 3-2.5 4.5-6 4.5L14 20" />
    </svg>
  ),
  range: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />
    </svg>
  ),
  sold: (
    <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M20 12l-8 8-9-9V3h8l9 9z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </svg>
  ),
};

// --- Page ---------------------------------------------------------------------

export default function Results() {
  const data = useAuctionData();
  const [params, setParams] = useSearchParams();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  const auctioneer = params.get('auctioneer') ?? '';
  const showExcluded = params.get('excluded') === '1';
  const sortParam = params.get('sort');
  const sortKey: SortKey = isSortKey(sortParam) ? sortParam : 'date-desc';
  const grouped = sortKey === 'date-desc' || sortKey === 'date-asc';
  const latest = data.valid[0]?.date ?? '';
  const [page, setPage] = useState(1);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
    setPage(1);
  };

  const quickRanges: Array<{ label: MessageKey; from: string; to: string }> = [
    { label: 'range.latest', from: latest, to: latest },
    { label: 'range.7d', from: daysBefore(latest, 6), to: '' },
    { label: 'range.30d', from: daysBefore(latest, 29), to: '' },
    { label: 'range.90d', from: daysBefore(latest, 89), to: '' },
    { label: 'range.1y', from: daysBefore(latest, 364), to: '' },
    { label: 'range.all', from: '', to: '' },
  ];

  const prevAvg = useMemo(() => previousSessionAvg(data.valid), [data.valid]);
  const rows = useMemo(
    () => sortRecords(filterRecords(showExcluded ? data.all : data.valid, { from, to, auctioneer }), sortKey),
    [data, from, to, auctioneer, showExcluded, sortKey],
  );
  const validRows = useMemo(() => rows.filter(isValid), [rows]);
  const summary = useMemo(() => totals(validRows), [validRows]);
  const auctionDays = useMemo(() => new Set(validRows.map((r) => r.date)).size, [validRows]);
  const dayTotals = useMemo(() => new Map([...groupBy(validRows, (r) => r.date)].map(([d, list]) => [d, totals(list)])), [validRows]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageGroups = grouped ? [...groupBy(pageRows, (r) => r.date)] : [['', pageRows] as const];
  const changeOf = (r: AuctionRecord) => percentChange(r.avg, prevAvg.get(r.id) ?? null);
  const sellThrough = summary.arrived > 0 ? (summary.sold / summary.arrived) * 100 : null;
  const spreadRatio = summary.avg !== null && summary.min !== null && summary.max !== null && summary.max > summary.min ? (summary.avg - summary.min) / (summary.max - summary.min) : null;

  // CSV headers stay in English so exported files are consistent for spreadsheets and other tools.
  const exportCsv = () => {
    const csv = toCsv(
      ['Source record ID', 'Auction date', 'Auctioneer', 'Lots', 'Qty arrived (kg)', 'Qty sold (kg)', 'Max price (₹/kg)', 'Min price (₹/kg)', 'Avg price (₹/kg)', 'Status', 'Notes'],
      rows.map((r) => [r.id, formatDate(r.date), r.auctioneer, r.lots, r.arrived, r.sold, r.max, r.min, r.avg, r.status, r.issues.join('; ')]),
      [`Source: ${data.source.name}, ${data.source.url}. Published auction results, not live bidding. Blank price = unavailable in source.`],
    );
    downloadCsv(`cardamom-auction-results${from ? `-${from}` : ''}${to ? `-to-${to}` : ''}.csv`, csv);
  };

  const rowClass = (r: AuctionRecord) => (isValid(r) ? '' : 'opacity-50');

  const sortControl = (
    <label className="flex items-center gap-2 text-xs text-muted">
      {t('results.sortBy')}
      <select className="input h-7 py-0 text-xs" value={sortKey} onChange={(e) => update({ sort: e.target.value === 'date-desc' ? '' : e.target.value })}>
        {SORTS.map((s) => (
          <option key={s.key} value={s.key}>{t(s.label)}</option>
        ))}
      </select>
    </label>
  );

  const groupHeading = (date: string): ReactNode => (grouped ? <DayHeading date={date} day={dayTotals.get(date)} /> : null);

  return (
    <>
      <PageHeader
        title={auctioneer || t('results.title')}
        subtitle={<PublishedBadge />}
        actions={
          <button type="button" className="btn" onClick={exportCsv} disabled={rows.length === 0}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
            {t('common.exportCsv')}
          </button>
        }
      />

      {/* Toolbar */}
      <div className="card mb-4 space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{t('results.quick')}</span>
          <div className="segmented flex-wrap">
            {quickRanges.map((q) => (
              <button key={q.label} type="button" aria-pressed={from === q.from && to === q.to} onClick={() => update({ from: q.from, to: q.to })}>
                {t(q.label)}
              </button>
            ))}
          </div>
        </div>
        <div className="border-t border-line pt-3">
          <FilterBar
            bare
            from={from}
            to={to}
            auctioneer={auctioneer}
            auctioneers={data.auctioneers}
            onChange={(k, v) => update({ [k]: v })}
            onClear={() => {
              const keep: Record<string, string> = {};
              if (showExcluded) keep.excluded = '1';
              if (sortParam) keep.sort = sortParam;
              setParams(keep, { replace: true });
              setPage(1);
            }}
            extra={
              <label className="flex h-8 items-center gap-2 text-[13px] text-body">
                <input type="checkbox" checked={showExcluded} onChange={(e) => update({ excluded: e.target.checked ? '1' : '' })} className="h-4 w-4 accent-accent" />
                {t('results.showExcluded')}
              </label>
            }
          />
        </div>
      </div>

      {/* Summary tiles */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <IconTile icon={icons.records} label={t('results.records')} footnote={tn('common.auctionDays', auctionDays)}>
          <TileValue>{formatInt(rows.length)}</TileValue>
        </IconTile>
        <IconTile icon={icons.avg} label={t('results.weightedAvg')}>
          <div className="text-[17px] leading-tight font-light whitespace-nowrap text-accent tabular-nums sm:text-xl">{formatPrice(summary.avg)}</div>
        </IconTile>
        <IconTile className="col-span-2 lg:col-span-1" icon={icons.range} label={t('results.range')}>
          {summary.min !== null && summary.max !== null ? (
            <div className="pt-1">
              <RangeTrack ratio={spreadRatio} />
              <div className="mt-1.5 flex justify-between gap-2 text-xs text-ink tabular-nums">
                <span>{formatPrice(summary.min, false)}</span>
                <span>{formatPrice(summary.max, false)}</span>
              </div>
            </div>
          ) : (
            <TileValue>{t('common.unavailable')}</TileValue>
          )}
        </IconTile>
        <IconTile className="col-span-2 lg:col-span-1" icon={icons.sold} label={t('results.totalSold')}>
          <TileValue>{formatKg(summary.sold)}</TileValue>
          {sellThrough !== null && (
            <div>
              <div className="h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.min(100, sellThrough)}%` }} />
              </div>
              <div className="mt-1 text-[11px] text-muted">{t('results.arrivedOf', { qty: formatKg(summary.arrived) })}</div>
            </div>
          )}
        </IconTile>
      </div>

      {/* Results */}
      <section className="card min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <h2 className="text-[13px] font-medium text-ink">{t('results.section')}</h2>
          {sortControl}
        </div>

        {rows.length === 0 ? (
          <EmptyState>{t('results.empty')}</EmptyState>
        ) : (
          <>
            {/* Table for tablets and desktops */}
            <div className="hidden overflow-x-auto md:block">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('col.auctioneer')}</th>
                    {!grouped && <th>{t('col.date')}</th>}
                    <th className="num">{t('col.lots')}</th>
                    <th className="num">{t('col.arrived')}</th>
                    <th className="num">{t('col.sold')}</th>
                    <th>{t('col.spread')}</th>
                    <th className="num" title={t('results.vsPrev')}>
                      {t('col.avg')}
                    </th>
                  </tr>
                </thead>
                {pageGroups.map(([date, list]) => (
                  <tbody key={date || 'all'}>
                    {grouped && (
                      <tr>
                        <td colSpan={6} className="bg-page py-2!">
                          {groupHeading(date)}
                        </td>
                      </tr>
                    )}
                    {list.map((r) => {
                      const share = soldShare(r);
                      return (
                        <tr key={r.id} className={rowClass(r)}>
                          <td className="max-w-80">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={r.auctioneer} />
                              <div className="min-w-0">
                                <div className="truncate text-ink" title={r.auctioneer}>{r.auctioneer}</div>
                                <RecordMeta r={r} />
                              </div>
                            </div>
                          </td>
                          {!grouped && (
                            <td className="tabular-nums">
                              <div>{formatDate(r.date)}</div>
                              <div className="text-[11px] text-muted">{formatWeekday(r.date)}</div>
                            </td>
                          )}
                          <td className="num">{formatInt(r.lots)}</td>
                          <td className="num">{formatKg(r.arrived)}</td>
                          <td className="num">
                            <div>{formatKg(r.sold)}</div>
                            {share !== null && <div className="text-[11px] text-muted">{share.toFixed(1)}%</div>}
                          </td>
                          <td>
                            <Spread r={r} />
                          </td>
                          <td className="num">
                            <div className="text-[14px] font-medium text-ink">{formatPrice(r.avg)}</div>
                            <Change value={changeOf(r)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
              </table>
            </div>

            {/* Card list for phones */}
            <div className="md:hidden">
              {pageGroups.map(([date, list]) => (
                <div key={date || 'all'}>
                  {grouped && <div className="border-b border-line bg-page px-4 py-2">{groupHeading(date)}</div>}
                  <ul className="divide-y divide-line">
                    {list.map((r) => {
                      const share = soldShare(r);
                      return (
                        <li key={r.id} className={`space-y-3 px-4 py-3.5 ${rowClass(r)}`}>
                          <div className="flex items-start gap-3">
                            <Avatar name={r.auctioneer} />
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[13px] text-ink">{r.auctioneer}</div>
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                                {!grouped && <span className="tabular-nums">{formatDate(r.date)}</span>}
                                <RecordMeta r={r} />
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-[15px] font-medium text-ink tabular-nums">{formatPrice(r.avg)}</div>
                              <Change value={changeOf(r)} />
                            </div>
                          </div>
                          <Spread r={r} wide />
                          <div className="flex justify-between text-[11px] text-muted tabular-nums">
                            <span>
                              {t('col.lots')} <span className="text-body">{formatInt(r.lots)}</span>
                            </span>
                            <span>
                              {t('col.sold')} <span className="text-body">{formatKg(r.sold)}</span>
                              {share !== null && ` · ${share.toFixed(1)}%`}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <div className="border-t border-line">
              <Pagination page={currentPage} pageCount={pageCount} total={rows.length} onPage={setPage} />
            </div>
          </>
        )}
      </section>

      <p className="mt-3 text-xs leading-relaxed text-muted">
        {t('results.vsPrev')}. {t('results.note')}
      </p>
    </>
  );
}
