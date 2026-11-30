import { t, type MessageKey } from '../i18n';
import { estimateValue, isEstimate } from '../lib/calculator';
import { formatPrice } from '../lib/format';

// Estimated value of a quantity at the day's lowest, average and highest auction prices.
// Estimates only (BR-008); the wording never suggests which price to expect or when to sell.

export type Rate = 'low' | 'avg' | 'high';

const LABEL: Record<Rate, MessageKey> = { low: 'rates.low', avg: 'rates.avg', high: 'rates.high' };

interface Props {
  kg: number;
  prices: Record<Rate, number | null>;
  /** Optional deductions in %, applied to every rate. */
  chargesPct?: number;
  /** Which rates to show, in order. */
  rates?: readonly Rate[];
}

/** Value (after any charges) at each rate; null where the price or quantity is unusable. */
export function valuesAtRates(kg: number, prices: Record<Rate, number | null>, chargesPct = 0): Record<Rate, number | null> {
  const at = (price: number | null) => {
    const e = estimateValue(kg, price, chargesPct);
    return isEstimate(e) ? e.net : null;
  };
  return { low: at(prices.low), avg: at(prices.avg), high: at(prices.high) };
}

export function RateValues({ kg, prices, chargesPct = 0, rates = ['low', 'avg', 'high'] }: Readonly<Props>) {
  const values = valuesAtRates(kg, prices, chargesPct);
  const shown = rates.filter((r) => values[r] !== null);
  if (shown.length === 0) return null;
  return (
    <dl className="divide-y divide-line overflow-hidden rounded border border-line bg-surface">
      {shown.map((r) => (
        <div key={r} className={`flex items-center justify-between gap-3 px-3 py-2 ${r === 'avg' ? 'bg-accent-soft' : ''}`}>
          <dt className="min-w-0 text-left">
            <span className="block text-[14px] text-ink">{t(LABEL[r])}</span>
            <span className="block text-[12px] text-muted tabular-nums">{t('rates.perKg', { price: formatPrice(prices[r], false) })}</span>
          </dt>
          <dd className="text-right text-[17px] font-medium whitespace-nowrap text-ink tabular-nums">{formatPrice(values[r], false)}</dd>
        </div>
      ))}
    </dl>
  );
}
