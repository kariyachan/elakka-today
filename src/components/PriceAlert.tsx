import { useEffect, useId, useMemo, useState } from 'react';
import { useDataState } from '../data/DataProvider';
import { t, type MessageKey } from '../i18n';
import { alertHit, fillAlertText, hitKey, type AlertHit, type AlertText, type PriceAlert } from '../lib/alertCore';
import { isAlert, parseAlertForm, type AlertFormError } from '../lib/alertForm';
import { latestComparison } from '../lib/analytics';
import { formatDate, formatPrice } from '../lib/format';
import { isIosSafari } from '../pwa';
import {
  dismissedHit,
  dismissHit,
  markNotified,
  notificationPermission,
  registerBackgroundCheck,
  requestNotifications,
  setAlert,
  showAlertNotification,
  usePriceAlert,
  type NotifyPermission,
} from '../pwa/alerts';
import { Icon } from './icons';
import { IconChip } from './ui';

// Price alerts: "tell me when the latest auction average is at or above / at or below ₹X".
// Facts about published prices only; the wording never suggests buying or selling.

/** Notification text in the current language; placeholders are filled when an alert fires. */
export function alertText(): AlertText {
  return { titleAbove: t('alert.notifyTitleAbove'), titleBelow: t('alert.notifyTitleBelow'), body: t('alert.notifyBody') };
}

const ERROR_TEXT: Record<AlertFormError, MessageKey> = {
  empty: 'alert.errorEmpty',
  above: 'alert.errorPrice',
  below: 'alert.errorPrice',
  order: 'alert.errorOrder',
};

const rupees = (v: number) => formatPrice(v, false);

function describeAlert(alert: PriceAlert): string {
  const parts: string[] = [];
  if (alert.above !== null) parts.push(t('alert.aboveShort', { price: rupees(alert.above) }));
  if (alert.below !== null) parts.push(t('alert.belowShort', { price: rupees(alert.below) }));
  return parts.join(' · ');
}

/** The latest auction day's average from the loaded data, or null while loading. */
function useLatestDay() {
  const state = useDataState();
  return useMemo(() => {
    if (state.kind !== 'ready') return null;
    const c = latestComparison(state.data.valid);
    return c ? { date: c.latest.key, avg: c.latest.avg } : null;
  }, [state]);
}

function bannerText(hit: AlertHit): string {
  const vars = { price: rupees(hit.avg), target: rupees(hit.target), date: formatDate(hit.date) };
  return hit.kind === 'above' ? t('alert.bannerAbove', vars) : t('alert.bannerBelow', vars);
}

/**
 * Shown at the top of every page while the latest auction meets the alert. Also sends a
 * system notification when new results arrive while the app is open in the background.
 */
export function PriceAlertBanner() {
  const alert = usePriceAlert();
  const day = useLatestDay();
  const hit = useMemo(() => alertHit(alert, day), [alert, day]);
  const key = hit ? hitKey(hit) : null;
  const [dismissed, setDismissed] = useState(dismissedHit);

  useEffect(() => {
    if (!hit || !key) return;
    const text = alertText();
    void markNotified(key, text).then((isNew) => {
      // On screen the banner is enough; in the background, a notification.
      if (isNew && document.visibilityState === 'hidden') {
        void showAlertNotification(fillAlertText(hit.kind === 'above' ? text.titleAbove : text.titleBelow, hit), fillAlertText(text.body, hit));
      }
    });
  }, [hit, key]);

  if (!hit || key === dismissed) return null;
  const tone = hit.kind === 'above' ? 'border-up/40 bg-up/10' : 'border-down/40 bg-down/10';
  return (
    <div role="status" className={`flex items-center justify-center gap-3 border-b px-4 py-2.5 text-[13px] text-ink ${tone}`}>
      <span className="shrink-0 text-accent" aria-hidden>
        {Icon.bell}
      </span>
      <p className="min-w-0">{bannerText(hit)}</p>
      <button
        type="button"
        className="btn shrink-0"
        onClick={() => {
          if (key) dismissHit(key);
          setDismissed(key);
        }}
      >
        {t('alert.ok')}
      </button>
    </div>
  );
}

function NotificationStatus({ permission, background, onEnable }: Readonly<{ permission: NotifyPermission; background: boolean; onEnable: () => void }>) {
  if (permission === 'granted') {
    return (
      <p className="text-[13px] text-body">
        <span className="text-up">✓</span> {t('alert.notifyOn')} {background ? t('alert.background') : t('alert.foreground')}
      </p>
    );
  }
  if (permission === 'default') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={onEnable}>
          {t('alert.enable')}
        </button>
        <p className="min-w-0 flex-1 text-[13px] text-muted">{t('alert.enableHint')}</p>
      </div>
    );
  }
  if (permission === 'denied') return <p className="text-[13px] text-muted">{t('alert.denied')}</p>;
  return <p className="text-[13px] text-muted">{isIosSafari(navigator.userAgent) ? t('alert.iosHint') : t('alert.unsupported')}</p>;
}

/** Set, change or remove the price alert. */
export function PriceAlertCard() {
  const id = useId();
  const alert = usePriceAlert();
  const day = useLatestDay();
  const [editing, setEditing] = useState(alert === null);
  const [aboveText, setAboveText] = useState(alert?.above?.toString() ?? '');
  const [belowText, setBelowText] = useState(alert?.below?.toString() ?? '');
  const [error, setError] = useState<AlertFormError | null>(null);
  const [permission, setPermission] = useState<NotifyPermission>(notificationPermission);
  const [background, setBackground] = useState(false);

  // Keep the background check registered while an alert is on and notifications are allowed.
  useEffect(() => {
    if (alert && permission === 'granted') void registerBackgroundCheck().then(setBackground);
  }, [alert, permission]);

  const save = () => {
    const parsed = parseAlertForm(aboveText, belowText);
    if (!isAlert(parsed)) {
      setError(parsed);
      return;
    }
    setError(null);
    setEditing(false);
    void setAlert(parsed, alertText());
  };

  const remove = () => {
    setAboveText('');
    setBelowText('');
    setError(null);
    setEditing(true);
    void setAlert(null, alertText());
  };

  const enable = async () => {
    const result = await requestNotifications();
    setPermission(result);
    if (result === 'granted') {
      void showAlertNotification(t('alert.testTitle'), t('alert.testBody'));
    }
  };

  const latest = day?.avg == null ? null : t('alert.latest', { price: rupees(day.avg), date: formatDate(day.date) });

  return (
    <section className="card overflow-hidden" aria-labelledby={`${id}-title`}>
      <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
        <IconChip>{Icon.bell}</IconChip>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-[15px] font-medium text-ink">
            {t('alert.title')}
          </h2>
          <p className="text-[12px] text-muted">{t('alert.subtitle')}</p>
        </div>
      </div>

      <div className="space-y-4 p-4">
        {latest && <p className="text-[13px] text-muted">{latest}</p>}

        {editing || !alert ? (
          <div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={`${id}-above`} className="label">
                  {t('alert.above')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[15px] text-muted">₹</span>
                  <input
                    id={`${id}-above`}
                    inputMode="decimal"
                    autoComplete="off"
                    className="input h-11 w-full pl-7 text-[17px] tabular-nums"
                    value={aboveText}
                    onChange={(e) => setAboveText(e.target.value)}
                    aria-invalid={error === 'above' || error === 'order'}
                    aria-describedby={error ? `${id}-error` : undefined}
                  />
                </div>
              </div>
              <div>
                <label htmlFor={`${id}-below`} className="label">
                  {t('alert.below')}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[15px] text-muted">₹</span>
                  <input
                    id={`${id}-below`}
                    inputMode="decimal"
                    autoComplete="off"
                    className="input h-11 w-full pl-7 text-[17px] tabular-nums"
                    value={belowText}
                    onChange={(e) => setBelowText(e.target.value)}
                    aria-invalid={error === 'below' || error === 'order'}
                    aria-describedby={error ? `${id}-error` : undefined}
                  />
                </div>
              </div>
            </div>
            <p className="mt-1.5 text-[12px] text-muted">{t('alert.hint')}</p>
            {error && (
              <p id={`${id}-error`} role="alert" className="mt-2 text-[13px] text-down">
                {t(ERROR_TEXT[error], { max: '1,00,000' })}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={save}>
                {t('alert.save')}
              </button>
              {alert && (
                <button type="button" className="btn" onClick={() => setEditing(false)}>
                  {t('alert.cancel')}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded border border-line bg-page px-3 py-2.5">
            <p className="min-w-0 flex-1 basis-56 text-[14px] text-ink">
              <span className="text-muted">{t('alert.on')}</span> {describeAlert(alert)}
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={() => setEditing(true)}>
                {t('alert.change')}
              </button>
              <button type="button" className="btn" onClick={remove}>
                {t('alert.remove')}
              </button>
            </div>
          </div>
        )}

        {alert && <NotificationStatus permission={permission} background={background} onEnable={() => void enable()} />}

        <p className="text-[12px] leading-relaxed text-muted">{t('alert.note')}</p>
      </div>
    </section>
  );
}
