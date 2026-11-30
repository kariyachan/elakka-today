import { lastCheckedAt, useDataState } from '../data/DataProvider';
import { t } from '../i18n';
import { formatDateTimeIst } from '../lib/format';
import { BUILD_ID, BUILD_TIME } from '../data/VersionCheck';

export function SourceFooter() {
  const state = useDataState();
  const data = state.kind === 'ready' ? state.data : null;

  return (
    <footer className="border-t border-line">
      <div className="mx-auto max-w-6xl space-y-1 px-4 py-4 text-[11px] leading-relaxed text-muted lg:px-6">
        <p>
          <span className="text-body">{t('footer.source')}</span> {t('footer.sourceText')}{' '}
          <a
            href="https://www.indianspices.com/marketing/price/domestic/daily-price-small.html"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent hover:underline"
          >
            Spices Board India
          </a>{' '}
          {t('footer.ministry')}
          {data && <> {t('footer.lastChecked', { time: formatDateTimeIst(lastCheckedAt(data)) })}</>}
        </p>
        <p>{t('footer.disclaimer')}</p>
        <p className="text-faint" title={formatDateTimeIst(BUILD_TIME)}>
          {t('version.build', { id: BUILD_ID })}
        </p>
      </div>
    </footer>
  );
}
