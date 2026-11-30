import { useMemo, useState, type ReactNode } from 'react';
import { lastCheckedAt, useAuctionData } from '../data/DataProvider';
import { useLiveFetch } from '../data/LiveFetch';
import type { AuctionData } from '../data/types';
import { t, type MessageKey } from '../i18n';
import { formatDate, formatDateTimeIst, formatInt, formatPrice, formatTimeIst } from '../lib/format';
import { Icon } from '../components/icons';
import { EmptyState, IconTile, MeterBar, PageHeader, Section, StatusPill, TileValue } from '../components/ui';

const HOW_KEYS: MessageKey[] = ['src.how1', 'src.how2', 'src.how3', 'src.how4', 'src.how5', 'src.how6', 'src.how7'];
/** Checks run at least nightly, so anything older than this is worth flagging. */
const STALE_HOURS = 26;

type Health = 'ok' | 'stale' | 'failed' | 'unknown';

export function healthOf(data: Pick<AuctionData, 'status'>, now = Date.now()): Health {
  const { status } = data;
  if (!status) return 'unknown';
  if (status.result === 'failed') return 'failed';
  const ageHours = (now - Date.parse(status.checkedAt)) / 3_600_000;
  return Number.isFinite(ageHours) && ageHours > STALE_HOURS ? 'stale' : 'ok';
}

const HEALTH_STYLE: Record<Health, { dot: string; text: string; label: MessageKey }> = {
  ok: { dot: 'bg-up', text: 'text-up', label: 'src.healthOk' },
  stale: { dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', label: 'src.healthStale' },
  failed: { dot: 'bg-down', text: 'text-down', label: 'src.healthFailed' },
  unknown: { dot: 'bg-faint', text: 'text-muted', label: 'src.healthUnknown' },
};

function Fact({ label, value }: Readonly<{ label: string; value: ReactNode }>) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-[15px] text-ink tabular-nums">{value}</div>
    </div>
  );
}

/** Auto-fetch schedule and the manual "Check now" button. */
function LiveFetchPanel() {
  const { available, status, checking, secondsLeft, checkNow } = useLiveFetch();
  if (!available) return <p className="text-[11px] leading-relaxed text-muted">{t('src.checkedValue')}</p>;
  const auto = status?.auto;
  const waiting = secondsLeft > 0 && !checking;
  let buttonLabel = t('live.checkNow');
  if (checking) buttonLabel = t('live.checking');
  else if (waiting) buttonLabel = t('live.wait', { s: secondsLeft });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-line bg-surface/70 px-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[13px] text-ink">
          <span className={`h-2 w-2 rounded-full ${auto?.enabled ? 'bg-up' : 'bg-faint'}`} aria-hidden />
          {t('live.autoTitle', { n: auto?.intervalMinutes ?? 20 })}
        </div>
        <p className="mt-0.5 text-[11px] text-muted">
          {auto?.enabled ? t('live.autoOn', { time: auto.nextAt ? formatTimeIst(auto.nextAt) : '—' }) : t('live.autoOff')}
        </p>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => void checkNow()} disabled={checking || waiting}>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9" />
          <path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" />
        </svg>
        {buttonLabel}
      </button>
    </div>
  );
}

export default function DataStatus() {
  const data = useAuctionData();
  const [showCleaned, setShowCleaned] = useState(false);
  const { status } = data;
  const oldest = data.all.at(-1)?.date;
  const health = healthOf(data);
  const style = HEALTH_STYLE[health];
  const used = data.counts.ok + data.counts.cleaned;
  const usedPct = data.counts.total > 0 ? (used / data.counts.total) * 100 : 0;
  const flaggedTotal = data.counts.cleaned + data.counts.invalid + data.counts.duplicate;

  let checkHint = t('src.checkUnknown');
  if (status?.result === 'failed') checkHint = t('src.checkFailed', { n: status.consecutiveFailures ?? 1 });
  else if (status?.result === 'updated') checkHint = t('src.checkUpdated');
  else if (status?.result === 'unchanged') checkHint = status.mode === 'quick' ? t('src.checkQuick') : t('src.checkFull');

  const flagged = useMemo(
    () => data.all.filter((r) => r.status === 'invalid' || r.status === 'duplicate' || (showCleaned && r.status === 'cleaned')),
    [data.all, showCleaned],
  );

  const sourceRows: Array<[MessageKey, ReactNode]> = [
    ['src.publisher', t('src.publisherValue', { name: data.source.name })],
    ['src.dataset', data.source.page],
    [
      'src.url',
      <a key="url" href={data.source.url} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">
        {data.source.url}
      </a>,
    ],
    ['src.type', t('src.typeValue')],
    ['src.coverage', t('src.coverageValue')],
  ];

  return (
    <>
      <PageHeader title={t('src.title')} subtitle={t('src.subtitle')} />

      <div className="grid gap-3 lg:grid-cols-3">
        {/* Data health */}
        <section className="card relative overflow-hidden lg:col-span-2" aria-label={t('src.health')}>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-accent-soft via-surface to-surface opacity-70" aria-hidden />
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-accent via-accent/50 to-transparent" aria-hidden />
          <div className="relative space-y-5 p-5">
            <div>
              <div className="text-xs text-muted">{t('src.health')}</div>
              <div className="mt-2 flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  {health === 'ok' && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-40 motion-reduce:animate-none ${style.dot}`} />}
                  <span className={`relative inline-flex h-3 w-3 rounded-full ${style.dot}`} />
                </span>
                <span className={`text-2xl font-light tracking-tight ${style.text}`}>{t(style.label)}</span>
              </div>
              <p className="mt-2 text-[13px] text-body">
                {t('src.lastChecked')}: <span className="text-ink tabular-nums">{formatDateTimeIst(lastCheckedAt(data))}</span>
                <span className="text-muted"> · {checkHint}</span>
              </p>
            </div>
            <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <Fact label={t('src.newResults')} value={formatDateTimeIst(data.lastChangedAt)} />
              <Fact label={t('src.fullArchive')} value={status?.lastFullFetchAt ? formatDateTimeIst(status.lastFullFetchAt) : t('common.unavailable')} />
            </div>
            <LiveFetchPanel />
          </div>
        </section>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <IconTile icon={Icon.database} label={t('src.records')} footnote={t('src.recordsHint', { from: formatDate(oldest), to: formatDate(data.all[0]?.date) })}>
            <TileValue>{formatInt(data.counts.total)}</TileValue>
          </IconTile>
          <IconTile icon={Icon.check} label={t('src.used')}>
            <TileValue>{formatInt(used)}</TileValue>
            <MeterBar pct={usedPct} tone="leaf" />
            <div className="text-[11px] text-muted">{t('src.usedShare', { pct: usedPct.toFixed(1) })}</div>
          </IconTile>
          <div className="col-span-2 lg:col-span-1">
            <IconTile
              icon={Icon.flag}
              label={t('src.flaggedCount')}
              footnote={t('src.flaggedHint', { cleaned: formatInt(data.counts.cleaned), invalid: data.counts.invalid, duplicate: data.counts.duplicate })}
            >
              <TileValue>{formatInt(flaggedTotal)}</TileValue>
            </IconTile>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section icon={Icon.globe} title={t('src.source')}>
          <dl className="divide-y divide-line text-[13px]">
            {sourceRows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[7.5rem_1fr] gap-x-4 px-4 py-2.5">
                <dt className="text-muted">{t(label)}</dt>
                <dd className="min-w-0 text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section icon={Icon.calculator} title={t('src.how')}>
          <ul className="space-y-2.5 p-4 text-[13px] text-body">
            {HOW_KEYS.map((k) => (
              <li key={k} className="flex gap-2.5">
                <span className="mt-0.5 shrink-0 text-up">{Icon.check}</span>
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="mt-6">
        <Section icon={Icon.history} title={t('src.log')}>
          {data.syncLog.length === 0 ? (
            <EmptyState>{t('src.logEmpty')}</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>{t('col.time')}</th>
                    <th>{t('col.result')}</th>
                    <th className="num">{t('col.sourceRows')}</th>
                    <th className="num">{t('col.added')}</th>
                    <th className="num">{t('col.corrected')}</th>
                    <th>{t('col.latestAuction')}</th>
                    <th>{t('col.details')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.syncLog.slice(0, 30).map((e) => {
                    const ok = e.status === 'success';
                    return (
                      <tr key={e.at}>
                        <td className="tabular-nums">{formatDateTimeIst(e.at)}</td>
                        <td>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${ok ? 'bg-up-soft text-up' : 'bg-down-soft text-down'}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-up' : 'bg-down'}`} />
                            {t(ok ? 'log.success' : 'log.failed')}
                          </span>
                        </td>
                        <td className="num">{formatInt(e.sourceRows ?? null)}</td>
                        <td className="num">{formatInt(e.added ?? null)}</td>
                        <td className="num">{formatInt(e.updated ?? null)}</td>
                        <td className="tabular-nums">{e.latestAuctionDate ? formatDate(e.latestAuctionDate) : '—'}</td>
                        <td className="max-w-md truncate text-muted" lang="en" title={e.error ?? e.reason}>
                          {e.error ?? e.reason ?? ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <div className="mt-6">
        <Section
          icon={Icon.flag}
          title={t('src.flagged')}
          actions={
            <label className="flex items-center gap-2 text-[13px] text-body">
              <input type="checkbox" checked={showCleaned} onChange={(e) => setShowCleaned(e.target.checked)} className="h-4 w-4 accent-accent" />
              {t('src.includeCleaned', { n: formatInt(data.counts.cleaned) })}
            </label>
          }
        >
          {flagged.length === 0 ? (
            <EmptyState>{t('src.flaggedEmpty')}</EmptyState>
          ) : (
            <div className="max-h-[28rem] overflow-auto">
              <table className="table-base">
                <thead className="sticky top-0 bg-surface">
                  <tr>
                    <th>{t('col.record')}</th>
                    <th>{t('col.date')}</th>
                    <th>{t('col.auctioneer')}</th>
                    <th className="num">{t('col.avg')}</th>
                    <th>{t('col.status')}</th>
                    <th>{t('col.issues')}</th>
                  </tr>
                </thead>
                <tbody>
                  {flagged.map((r) => (
                    <tr key={r.id}>
                      <td className="text-muted tabular-nums">#{r.id}</td>
                      <td className="tabular-nums">{formatDate(r.date)}</td>
                      <td className="max-w-64 truncate" title={r.auctioneer}>{r.auctioneer}</td>
                      <td className="num">{formatPrice(r.avg)}</td>
                      <td>
                        <StatusPill status={r.status} />
                      </td>
                      <td className="text-xs whitespace-normal text-muted" lang="en">{r.issues.join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="border-t border-line px-4 py-2 text-[11px] text-muted">{t('src.issuesNote')}</p>
        </Section>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-muted">{t('src.usage')}</p>
    </>
  );
}
