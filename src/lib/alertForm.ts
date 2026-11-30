import { MAX_ALERT_PRICE, type PriceAlert } from './alertCore';
import { parseAmount } from './calculator';

export type AlertFormError = 'empty' | 'above' | 'below' | 'order';

function price(text: string): number | null | 'invalid' {
  if (text.trim() === '') return null;
  const n = parseAmount(text);
  return n === null || n <= 0 || n > MAX_ALERT_PRICE ? 'invalid' : Math.round(n);
}

/** Turn the two typed prices into an alert (whole rupees), or say which input is wrong. */
export function parseAlertForm(aboveText: string, belowText: string): PriceAlert | AlertFormError {
  const above = price(aboveText);
  const below = price(belowText);
  if (above === 'invalid') return 'above';
  if (below === 'invalid') return 'below';
  if (above === null && below === null) return 'empty';
  if (above !== null && below !== null && below >= above) return 'order';
  return { above, below };
}

export function isAlert(v: PriceAlert | AlertFormError): v is PriceAlert {
  return typeof v === 'object';
}
