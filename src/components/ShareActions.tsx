import { useEffect, useMemo, useState } from 'react';
import type { AuctionRecord } from '../data/types';
import { t } from '../i18n';
import type { LatestComparison } from '../lib/analytics';
import { appUrl, buildPriceSummary, whatsAppLink } from '../lib/share';

const COPIED_MS = 2_000;

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" />
    </svg>
  );
}

/**
 * "Share on WhatsApp" for today's price, plus Copy and (where the phone supports it)
 * the system share sheet. The message is facts only, with the source.
 */
export function ShareActions({ comparison, sessions }: Readonly<{ comparison: LatestComparison; sessions: readonly AuctionRecord[] }>) {
  const text = useMemo(() => buildPriceSummary({ comparison, sessions, url: appUrl() }), [comparison, sessions]);
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard blocked (e.g. insecure context): the WhatsApp button still works.
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ text });
    } catch {
      // Cancelled by the user, or not allowed: nothing to do.
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={whatsAppLink(text)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn"
      >
        {/* WhatsApp's darker teal keeps the icon above 3:1 contrast in both themes. */}
        <span className="text-[#128c7e]">
          <WhatsAppIcon />
        </span>
        {t('share.whatsapp')}
      </a>
      <button type="button" className="btn" onClick={() => void copy()} title={t('share.copyTitle')} aria-live="polite">
        {copied ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-up" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </svg>
        )}
        {copied ? t('share.copied') : t('share.copy')}
      </button>
      {canNativeShare && (
        <button type="button" className="btn px-2" onClick={() => void nativeShare()} aria-label={t('share.more')} title={t('share.more')}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <circle cx="18" cy="5" r="2.5" />
            <circle cx="6" cy="12" r="2.5" />
            <circle cx="18" cy="19" r="2.5" />
            <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
          </svg>
        </button>
      )}
    </div>
  );
}
