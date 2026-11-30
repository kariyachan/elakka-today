import { useEffect } from 'react';
import { useDataUpdate } from '../data/DataProvider';
import { useLiveFetch, type CheckNotice } from '../data/LiveFetch';
import { useVersionCheck } from '../data/VersionCheck';
import { t } from '../i18n';
import { formatDate } from '../lib/format';

const AUTO_HIDE_MS = 30_000;
const CHECK_HIDE_MS = 8_000;

function checkMessage(n: CheckNotice): string {
  switch (n.kind) {
    case 'added':
      return t('live.resultAdded', { n: n.n });
    case 'failed':
      return t('live.resultFailed');
    case 'cooldown':
      return t('live.resultCooldown', { s: n.seconds });
    default:
      return t('live.resultNone');
  }
}

function Toast({ dot, text, onDismiss }: Readonly<{ dot: string; text: string; onDismiss: () => void }>) {
  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded bg-ink py-2 pr-2 pl-3.5 text-[13px] text-surface shadow-lg">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span>{text}</span>
      <button type="button" onClick={onDismiss} className="rounded px-2 py-1 text-xs text-surface/75 hover:bg-surface/10 hover:text-surface">
        {t('common.dismiss')}
      </button>
    </div>
  );
}

/** New-results notice (from background polling) and "Check now" result notice. */
export function UpdateNotice() {
  const { update, dismissUpdate } = useDataUpdate();
  const { notice, dismissNotice } = useLiveFetch();
  const version = useVersionCheck();

  useEffect(() => {
    if (!update) return;
    const timer = window.setTimeout(dismissUpdate, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [update, dismissUpdate]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(dismissNotice, CHECK_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, dismissNotice]);

  let checkDot = 'bg-faint';
  if (notice?.kind === 'added') checkDot = 'bg-up';
  else if (notice?.kind === 'failed') checkDot = 'bg-down';
  else if (notice?.kind === 'cooldown') checkDot = 'bg-amber-500';

  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex flex-col items-center gap-2 px-4 md:bottom-5">
      {version.updateAvailable && (
        <div role="status" className="pointer-events-auto flex items-center gap-3 rounded bg-ink py-2 pr-2 pl-3.5 text-[13px] text-surface shadow-lg">
          <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
          <span>{t('version.available')}</span>
          <button type="button" onClick={version.reload} className="rounded bg-accent px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-strong">
            {t('version.reload')}
          </button>
          <button type="button" onClick={version.dismiss} className="rounded px-2 py-1 text-xs text-surface/75 hover:bg-surface/10 hover:text-surface">
            {t('common.dismiss')}
          </button>
        </div>
      )}
      {notice && <Toast key={notice.id} dot={checkDot} text={checkMessage(notice)} onDismiss={dismissNotice} />}
      {update && (
        <Toast
          dot="bg-up"
          text={`${t('notice.newResults')}${update.latestAuctionDate ? ` · ${t('notice.latest', { date: formatDate(update.latestAuctionDate) })}` : ''}`}
          onDismiss={dismissUpdate}
        />
      )}
    </div>
  );
}
