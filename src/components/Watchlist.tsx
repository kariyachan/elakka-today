import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useDataState } from '../data/DataProvider';
import { t } from '../i18n';
import { auctioneerLatest } from '../lib/analytics';
import { formatDate, formatPrice } from '../lib/format';
import { WatchlistSkeleton } from './Skeleton';
import { arrowOf, toneClass } from './ui';

/** Left-hand list of auctioneers with their latest average, like a market watchlist. */
export function Watchlist() {
  const state = useDataState();
  const [query, setQuery] = useState('');
  const location = useLocation();
  const [params] = useSearchParams();
  const selected = location.pathname === '/results' ? params.get('auctioneer') : null;

  const items = useMemo(() => (state.kind === 'ready' ? auctioneerLatest(state.data.valid) : []), [state]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.auctioneer.toLowerCase().includes(q)) : items;
  }, [items, query]);

  if (state.kind === 'loading') return <WatchlistSkeleton />;
  if (state.kind !== 'ready') return null;

  return (
    <aside className="flex h-full flex-col" aria-label={t('watch.title')}>
      <div className="border-b border-line p-3">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-faint" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('watch.search')}
            aria-label={t('watch.search')}
            className="input w-full pr-10 pl-8"
          />
          <span className="absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted tabular-nums">
            {filtered.length}/{items.length}
          </span>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-muted">{t('watch.subtitle')}</p>
      </div>

      <ul className="flex-1 overflow-y-auto">
        {filtered.length === 0 && <li className="px-4 py-8 text-center text-xs text-muted">{t('watch.empty', { q: query })}</li>}
        {filtered.map((item) => {
          const isSelected = selected === item.auctioneer;
          return (
            <li key={item.auctioneer}>
              <Link
                to={`/results?auctioneer=${encodeURIComponent(item.auctioneer)}`}
                aria-current={isSelected ? 'true' : undefined}
                title={item.active ? item.auctioneer : `${item.auctioneer} · ${t('watch.inactive')}`}
                className={`flex items-center gap-3 border-b border-line px-4 py-2.5 hover:bg-hover ${isSelected ? 'bg-accent-soft' : ''} ${
                  item.active ? '' : 'opacity-55'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] text-ink">{item.auctioneer}</div>
                  <div className="text-[11px] text-muted tabular-nums">{formatDate(item.date)}</div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <div className={`text-[13px] ${toneClass(item.changePct) || 'text-ink'}`}>{formatPrice(item.avg)}</div>
                  <div className={`text-[11px] ${toneClass(item.changePct) || 'text-muted'}`}>
                    {item.changePct === null ? '—' : `${arrowOf(item.changePct)} ${Math.abs(item.changePct).toFixed(2)}%`}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
