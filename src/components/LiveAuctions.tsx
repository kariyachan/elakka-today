import { t } from '../i18n';
import { Icon } from './icons';
import { IconChip } from './ui';

// Links to the Spices Board's official live streams of the e-auctions on YouTube, as listed
// on the Spices Board website under "Live auction channels". The app links out rather than
// embedding the video, so it never shows or re-publishes live bidding itself.

export const LIVE_CHANNELS = [
  { key: 'live.bodi', url: 'https://www.youtube.com/c/SpicesBoardIndiaMarketingBodieauction' },
  { key: 'live.puttady', url: 'https://www.youtube.com/@sbeauctionputtady/streams' },
] as const;

export function LiveAuctions() {
  return (
    <section className="card overflow-hidden" aria-labelledby="live-auctions-title">
      <div className="flex items-center gap-2.5 px-4 py-3">
        <IconChip>{Icon.play}</IconChip>
        <div className="min-w-0">
          <h2 id="live-auctions-title" className="text-[15px] font-medium text-ink">
            {t('live.title')}
          </h2>
          <p className="text-[12px] text-muted">{t('live.subtitle')}</p>
        </div>
      </div>
      <div className="grid gap-2 border-t border-line p-4 sm:grid-cols-2">
        {LIVE_CHANNELS.map((c) => (
          <a
            key={c.key}
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 items-center gap-3 rounded border border-line-strong px-3 py-2.5 hover:border-accent hover:bg-accent-soft"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-down opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-down" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium text-ink">{t(c.key)}</span>
              <span className="block text-[12px] text-muted">{t('live.youtube')}</span>
            </span>
            <span className="shrink-0 text-muted" aria-hidden>
              ↗
            </span>
          </a>
        ))}
      </div>
      <p className="border-t border-line px-4 py-2.5 text-[12px] leading-relaxed text-muted">{t('live.note')}</p>
    </section>
  );
}
