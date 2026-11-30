import type { AuctionRecord } from '../data/types';
import { t, tn } from '../i18n';
import type { LatestComparison } from './analytics';
import { formatDate, formatPrice } from './format';

// Builds the plain-text price summary people share on WhatsApp. Facts only: no advice,
// with the source and a "not live bidding" note, in the current app language.

/** List up to this many auctioneer names; beyond that just give the count. */
const MAX_NAMES = 2;

function arrowFor(change: number): string {
  if (change > 0) return '▲';
  if (change < 0) return '▼';
  return '•';
}

export function buildPriceSummary({
  comparison,
  sessions,
  url,
}: {
  comparison: LatestComparison;
  sessions: readonly Pick<AuctionRecord, 'auctioneer'>[];
  url: string;
}): string {
  const { latest, previous, change, changePct } = comparison;
  const lines: string[] = [];

  lines.push(`🌿 ${t('share.title', { date: formatDate(latest.key) })}`);

  let avgLine = t('share.avg', { price: formatPrice(latest.avg) });
  if (previous && change !== null && changePct !== null) {
    avgLine += ` ${t('share.change', {
      arrow: arrowFor(change),
      amount: formatPrice(Math.abs(change)),
      pct: `${Math.abs(changePct).toFixed(2)}%`,
      date: formatDate(previous.key),
    })}`;
  }
  lines.push(avgLine);

  if (latest.max !== null || latest.min !== null) {
    lines.push(t('share.range', { high: formatPrice(latest.max, false), low: formatPrice(latest.min, false) }));
  }

  const names = [...new Set(sessions.map((s) => s.auctioneer))];
  const auctions = tn('common.auctions', latest.sessions);
  lines.push(names.length > 0 && names.length <= MAX_NAMES ? `${auctions} · ${names.join(', ')}` : auctions);

  lines.push(t('share.note'));
  lines.push(url);
  return lines.join('\n');
}

/** WhatsApp "click to chat" link that opens the app (or WhatsApp Web) with the text filled in. */
export function whatsAppLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** Public address of this app, including the GitHub Pages sub-path. */
export function appUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}
