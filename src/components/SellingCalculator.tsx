import { useEffect, useId, useMemo, useState } from 'react';
import { t, type MessageKey } from '../i18n';
import { estimateValue, isEstimate, LIMITS, parseAmount, type EstimateError } from '../lib/calculator';
import { formatDate, formatPrice } from '../lib/format';
import { Icon } from './icons';
import { IconChip } from './ui';

// Selling-value estimate (BRD FR-008). Figures are estimates only (BR-008): the wording
// never suggests whether to sell, and charges are whatever the user enters.

type Basis = 'avg' | 'week' | 'high' | 'low' | 'custom';

interface Props {
  date: string;
  avg: number | null;
  weekAvg: number | null;
  high: number | null;
  low: number | null;
}

const QUICK_KG = [10, 25, 50, 100];
const STORAGE_KEY = 'elakka.calc';

const BASIS_LABEL: Record<Basis, MessageKey> = {
  avg: 'calc.basis.avg',
  week: 'calc.basis.week',
  high: 'calc.basis.high',
  low: 'calc.basis.low',
  custom: 'calc.basis.custom',
};

const ERROR_TEXT: Record<EstimateError, MessageKey> = {
  quantity: 'calc.errorQuantity',
  price: 'calc.errorPrice',
  charges: 'calc.errorCharges',
};

/** Remember the last quantity and charges on this device only. */
function loadSaved(): { kg: string; charges: string } {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { kg?: unknown; charges?: unknown };
    return { kg: typeof v.kg === 'string' ? v.kg : '', charges: typeof v.charges === 'string' ? v.charges : '' };
  } catch {
    return { kg: '', charges: '' };
  }
}

const rupees = (v: number) => formatPrice(v);

export function SellingCalculator({ date, avg, weekAvg, high, low }: Readonly<Props>) {
  const id = useId();
  const saved = useMemo(loadSaved, []);
  const [kgText, setKgText] = useState(saved.kg);
  const [chargesText, setChargesText] = useState(saved.charges);
  const [basis, setBasis] = useState<Basis>('avg');
  const [customText, setCustomText] = useState(avg === null ? '' : avg.toFixed(2));

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ kg: kgText, charges: chargesText }));
    } catch {
      // storage blocked: nothing to remember
    }
  }, [kgText, chargesText]);

  const prices: Record<Basis, number | null> = { avg, week: weekAvg, high, low, custom: parseAmount(customText) };
  const options = (Object.keys(BASIS_LABEL) as Basis[]).filter((b) => b === 'custom' || prices[b] !== null);
  const price = prices[basis];
  const kg = parseAmount(kgText);
  const charges = chargesText.trim() === '' ? 0 : parseAmount(chargesText);
  const result = kgText.trim() === '' ? null : estimateValue(kg, price, charges);
  const estimate = result && isEstimate(result) ? result : null;
  const rangeLow = estimate && low !== null ? estimate.kg * low : null;
  const rangeHigh = estimate && high !== null ? estimate.kg * high : null;

  return (
    <section className="card overflow-hidden" aria-labelledby={`${id}-title`}>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <IconChip>{Icon.calculator}</IconChip>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-[13px] font-medium text-ink">
            {t('calc.title')}
          </h2>
          <p className="text-[11px] text-muted">{t('calc.subtitle')}</p>
        </div>
      </div>

      <div className="grid gap-5 p-4 md:grid-cols-2">
        {/* Inputs */}
        <div className="space-y-4">
          <div>
            <label htmlFor={`${id}-kg`} className="label">
              {t('calc.quantity')}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <input
                  id={`${id}-kg`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="input w-36 pr-10 text-[15px] tabular-nums"
                  placeholder="50"
                  value={kgText}
                  onChange={(e) => setKgText(e.target.value)}
                  aria-invalid={result === 'quantity'}
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted">{t('calc.kgUnit')}</span>
              </div>
              <div className="segmented">
                {QUICK_KG.map((q) => (
                  <button key={q} type="button" aria-pressed={kgText === String(q)} onClick={() => setKgText(String(q))}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <fieldset>
            <legend className="label">{t('calc.priceBasis')}</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {options.map((b) => (
                <label
                  key={b}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-[3px] border px-3 py-2 text-[13px] transition-colors ${
                    basis === b ? 'border-accent bg-accent-soft text-ink' : 'border-line-strong text-body hover:bg-hover'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input type="radio" name={`${id}-basis`} value={b} checked={basis === b} onChange={() => setBasis(b)} className="accent-accent" />
                    {t(BASIS_LABEL[b])}
                  </span>
                  {b !== 'custom' && <span className="text-xs text-muted tabular-nums">{formatPrice(prices[b], false)}</span>}
                </label>
              ))}
            </div>
            {basis === 'custom' && (
              <div className="mt-2">
                <label htmlFor={`${id}-price`} className="label">
                  {t('calc.customPrice')}
                </label>
                <input
                  id={`${id}-price`}
                  inputMode="decimal"
                  autoComplete="off"
                  className="input w-36 tabular-nums"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  aria-invalid={result === 'price'}
                />
              </div>
            )}
          </fieldset>

          <div>
            <label htmlFor={`${id}-charges`} className="label">
              {t('calc.charges')}
            </label>
            <div className="relative w-36">
              <input
                id={`${id}-charges`}
                inputMode="decimal"
                autoComplete="off"
                className="input w-full pr-7 tabular-nums"
                placeholder="0"
                value={chargesText}
                onChange={(e) => setChargesText(e.target.value)}
                aria-invalid={result === 'charges'}
                aria-describedby={`${id}-charges-hint`}
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted">%</span>
            </div>
            <p id={`${id}-charges-hint`} className="mt-1 text-[11px] text-muted">
              {t('calc.chargesHint')}
            </p>
          </div>
        </div>

        {/* Result */}
        <div className="flex flex-col rounded border border-line bg-page p-4" aria-live="polite">
          {estimate ? (
            <>
              <div className="text-xs text-muted">{estimate.chargesPct > 0 ? t('calc.net') : t('calc.gross')}</div>
              <div className="mt-1 text-[30px] leading-none font-light tracking-tight text-accent tabular-nums">{rupees(estimate.net)}</div>
              <dl className="mt-4 space-y-1.5 text-[13px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">
                    {t('calc.formula', { kg: estimate.kg.toLocaleString('en-IN'), price: formatPrice(estimate.pricePerKg) })}
                  </dt>
                  <dd className="text-ink whitespace-nowrap tabular-nums">{rupees(estimate.gross)}</dd>
                </div>
                {estimate.chargesPct > 0 && (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt className="text-muted">{t('calc.less', { pct: estimate.chargesPct })}</dt>
                      <dd className="text-down whitespace-nowrap tabular-nums">− {rupees(estimate.charges)}</dd>
                    </div>
                    <div className="flex justify-between gap-3 border-t border-line pt-1.5">
                      <dt className="text-body">{t('calc.net')}</dt>
                      <dd className="font-medium text-ink whitespace-nowrap tabular-nums">{rupees(estimate.net)}</dd>
                    </div>
                  </>
                )}
              </dl>
              {rangeLow !== null && rangeHigh !== null && (
                <p className="mt-3 text-xs text-muted">{t('calc.range', { low: formatPrice(rangeLow, false), high: formatPrice(rangeHigh, false) })}</p>
              )}
              <p className="mt-1 text-[11px] text-faint">{t('calc.priceDate', { date: formatDate(date) })}</p>
            </>
          ) : (
            <p className="m-auto py-6 text-center text-[13px] text-muted">
              {result === null ? t('calc.enterQuantity') : t(ERROR_TEXT[result as EstimateError], { max: LIMITS.maxKg.toLocaleString('en-IN') })}
            </p>
          )}
          <p className="mt-auto border-t border-line pt-3 text-[11px] leading-relaxed text-muted">{t('calc.disclaimer')}</p>
        </div>
      </div>
    </section>
  );
}
