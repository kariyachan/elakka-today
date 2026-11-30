import type { ReactNode } from 'react';
import { t } from '../i18n';

interface Props {
  from: string;
  to: string;
  auctioneer?: string;
  auctioneers?: string[];
  onChange: (key: 'from' | 'to' | 'auctioneer', value: string) => void;
  onClear: () => void;
  extra?: ReactNode;
  /** Drop the divider and spacing, for use inside a card. */
  bare?: boolean;
}

/** Date range + optional auctioneer filter. Values are ISO dates; the browser shows them in local format. */
export function FilterBar({ from, to, auctioneer, auctioneers, onChange, onClear, extra, bare = false }: Readonly<Props>) {
  const hasFilters = Boolean(from || to || auctioneer);
  return (
    <div className={`grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap ${bare ? '' : 'mb-4 border-b border-line pb-4'}`}>
      <div className="min-w-0">
        <label htmlFor="f-from" className="label">{t('common.from')}</label>
        <input id="f-from" type="date" className="input w-full" value={from} max={to || undefined} onChange={(e) => onChange('from', e.target.value)} />
      </div>
      <div className="min-w-0">
        <label htmlFor="f-to" className="label">{t('common.to')}</label>
        <input id="f-to" type="date" className="input w-full" value={to} min={from || undefined} onChange={(e) => onChange('to', e.target.value)} />
      </div>
      {auctioneers && (
        <div className="col-span-2 min-w-0 sm:max-w-sm sm:flex-1">
          <label htmlFor="f-auctioneer" className="label">{t('common.auctioneer')}</label>
          <select id="f-auctioneer" className="input w-full" value={auctioneer ?? ''} onChange={(e) => onChange('auctioneer', e.target.value)}>
            <option value="">{t('common.allAuctioneers')}</option>
            {auctioneers.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      )}
      {extra && <div className="col-span-2 flex flex-wrap items-end gap-3 sm:contents">{extra}</div>}
      {hasFilters && (
        <button type="button" className="btn col-span-2 justify-center sm:col-auto" onClick={onClear}>
          {t('common.clear')}
        </button>
      )}
    </div>
  );
}
