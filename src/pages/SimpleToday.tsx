import { useId, useMemo, useState } from 'react';
import { useAuctionData } from '../data/DataProvider';
import { t, tn } from '../i18n';
import { filterRecords, latestComparison, weekSummary } from '../lib/analytics';
import { estimateValue, isEstimate, parseAmount } from '../lib/calculator';
import { formatDate, formatPrice, formatTimeOnDay, formatWeekday } from '../lib/format';
import { appUrl, buildPriceSummary, whatsAppLink } from '../lib/share';
import { LiveAuctions } from '../components/LiveAuctions';
import { PriceAlertCard } from '../components/PriceAlert';
import { RateValues } from '../components/RateValues';
import { EmptyState, PublishedBadge } from '../components/ui';

// Simple farmer view: the latest price in very large text, plain-language change,
// highest/lowest, this week's average, a one-box value estimate and a WhatsApp button.
// Facts only; nothing here suggests whether to sell.

const CALC_KEY = 'elakka.simpleKg';

function toneText(v: number | null): string {
  if (v === null || v === 0) return 'text-body';
  return v > 0 ? 'text-up' : 'text-down';
}

function savedKg(): string {
  try {
    return localStorage.getItem(CALC_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function SimpleToday({ onShowDetails }: Readonly<{ onShowDetails: () => void }>) {
  const data = useAuctionData();
  const id = useId();
  const comparison = useMemo(() => latestComparison(data.valid), [data.valid]);
  const week = useMemo(() => weekSummary(data.valid), [data.valid]);
  const latestDate = comparison?.latest.key;
  const sessions = useMemo(() => (latestDate ? filterRecords(data.valid, { from: latestDate, to: latestDate }) : []), [data.valid, latestDate]);
  const [kgText, setKgText] = useState(savedKg);

  if (!comparison) {
    return (
      <div className="card">
        <EmptyState>{t('dash.empty')}</EmptyState>
      </div>
    );
  }

  const { latest, previous, change } = comparison;
  let changeText = '';
  if (previous && change !== null) {
    const vars = { amount: formatPrice(Math.abs(change), false), date: formatDate(previous.key) };
    if (Math.round(change) > 0) changeText = `▲ ${t('simple.up', vars)}`;
    else if (Math.round(change) < 0) changeText = `▼ ${t('simple.down', vars)}`;
    else changeText = t('simple.same', vars);
  }

  const kg = parseAmount(kgText);
  const estimate = kgText.trim() === '' ? null : estimateValue(kg, latest.avg);
  const value = estimate && isEstimate(estimate) ? estimate.gross : null;
  const weekChange = week?.changePct ?? null;
  const shareText = buildPriceSummary({ comparison, sessions, url: appUrl() });

  const onKg = (v: string) => {
    setKgText(v);
    try {
      localStorage.setItem(CALC_KEY, v);
    } catch {
      // storage blocked
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-4 text-[16px]">
      {/* Latest price */}
      <section className="card relative overflow-hidden px-5 py-6 text-center" aria-labelledby={`${id}-price`}>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-accent-soft to-surface opacity-80" aria-hidden />
        <div className="relative">
          <h1 id={`${id}-price`} className="text-[15px] text-body">
            {t('simple.label')}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            {formatDate(latest.key)} · {formatWeekday(latest.key)}
          </p>
          <p className="text-[12px] text-muted">{t('time.updated', { time: formatTimeOnDay(data.lastChangedAt, latest.key) })}</p>
          <div className="mt-3 text-[64px] leading-none font-light tracking-tight text-ink tabular-nums sm:text-[76px]">{formatPrice(latest.avg, false)}</div>
          <div className="mt-1 text-[15px] text-muted">{t('simple.perKg')}</div>
          {changeText && <p className={`mt-4 text-[18px] font-medium ${toneText(change)}`}>{changeText}</p>}
          <div className="mt-3 flex justify-center">
            <PublishedBadge />
          </div>
        </div>
      </section>

      {/* Highest and lowest */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card px-4 py-4 text-center">
          <div className="text-[14px] text-muted">{t('simple.high')}</div>
          <div className="mt-1 text-[28px] font-light text-ink tabular-nums">{formatPrice(latest.max, false)}</div>
        </div>
        <div className="card px-4 py-4 text-center">
          <div className="text-[14px] text-muted">{t('simple.low')}</div>
          <div className="mt-1 text-[28px] font-light text-ink tabular-nums">{formatPrice(latest.min, false)}</div>
        </div>
      </div>

      <div className="card space-y-2 px-5 py-4 text-[15px]">
        <p className="text-body">{t('simple.auctions', { auctions: tn('common.auctions', latest.sessions) })}</p>
        {sessions.length > 0 && (
          <ul className="divide-y divide-line rounded border border-line">
            {sessions.map((s) => (
              <li key={s.id} className="px-3 py-2">
                <div className="truncate text-[14px] text-ink" title={s.auctioneer}>
                  {s.auctioneer}
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 text-[13px] tabular-nums">
                  <span className="text-body">{t('simple.sessionAvg', { price: formatPrice(s.avg, false) })}</span>
                  <span className="text-muted">{t('simple.sessionRange', { low: formatPrice(s.min, false), high: formatPrice(s.max, false) })}</span>
                </div>
                {s.seenAt && <div className="text-[12px] text-muted">{t('time.found', { time: formatTimeOnDay(s.seenAt, s.date) })}</div>}
              </li>
            ))}
          </ul>
        )}
        {sessions.some((s) => s.seenAt) && <p className="text-[12px] text-faint">{t('time.note')}</p>}
        {week?.thisWeek.avg != null && (
          <p className="text-body">
            {t('simple.week', { price: formatPrice(week.thisWeek.avg, false) })}
            {weekChange !== null && ' '}
            {weekChange !== null && (
              <span className={toneText(weekChange)}>
                ({weekChange >= 0 ? t('simple.weekUp', { pct: `${Math.abs(weekChange).toFixed(1)}%` }) : t('simple.weekDown', { pct: `${Math.abs(weekChange).toFixed(1)}%` })})
              </span>
            )}
          </p>
        )}
      </div>

      <LiveAuctions />

      {/* One-box value estimate */}
      <section className="card px-5 py-5" aria-labelledby={`${id}-calc`}>
        <h2 id={`${id}-calc`} className="text-[17px] font-medium text-ink">
          {t('simple.calcTitle')}
        </h2>
        <label htmlFor={`${id}-kg`} className="mt-3 block text-[14px] text-muted">
          {t('simple.calcLabel')}
        </label>
        <div className="relative mt-1">
          <input
            id={`${id}-kg`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="50"
            value={kgText}
            onChange={(e) => onKg(e.target.value)}
            aria-invalid={estimate !== null && !isEstimate(estimate)}
            className="h-14 w-full rounded-[4px] border border-line-strong bg-surface px-4 pr-16 text-[24px] text-ink tabular-nums focus:border-accent focus:outline-none"
          />
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[16px] text-muted">{t('calc.kgUnit')}</span>
        </div>
        <div className="mt-4 min-h-[72px] rounded bg-page px-4 py-3 text-center" aria-live="polite">
          {value !== null ? (
            <>
              <div className="text-[14px] text-muted">{t('simple.calcResult')}</div>
              <div className="text-[34px] leading-tight font-light text-accent tabular-nums">{formatPrice(value, false)}</div>
              <div className="text-[13px] text-muted">{t('simple.calcBasis', { price: formatPrice(latest.avg) })}</div>
              <div className="mt-3 text-left">
                <div className="mb-1.5 text-center text-[13px] text-muted">{t('rates.title')}</div>
                <RateValues kg={kg ?? 0} prices={{ low: latest.min, avg: latest.avg, high: latest.max }} />
              </div>
            </>
          ) : (
            <p className="py-3 text-[14px] text-muted">{kgText.trim() === '' ? t('simple.calcEmpty') : t('calc.errorQuantity', { max: '10,00,000' })}</p>
          )}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">{t('simple.calcNote')}</p>
      </section>

      <PriceAlertCard />

      {/* Share and more */}
      <a
        href={whatsAppLink(shareText)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-14 w-full items-center justify-center gap-2 rounded-[4px] bg-[#075e54] text-[17px] font-medium text-white hover:bg-[#064d45]"
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
        </svg>
        {t('simple.share')}
      </a>
      <button type="button" onClick={onShowDetails} className="btn h-12 w-full justify-center text-[15px]">
        {t('simple.details')}
      </button>

      <p className="pb-2 text-center text-[12px] leading-relaxed text-muted">{t('footer.disclaimer')}</p>
    </div>
  );
}
