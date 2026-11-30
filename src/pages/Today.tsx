import type { ReactNode } from 'react';
import { Icon } from '../components/icons';
import { t, useLang } from '../i18n';
import { useViewMode, type ViewMode } from '../lib/viewMode';
import Dashboard from './Dashboard';
import SimpleToday from './SimpleToday';

/** Switch between the simple farmer view and the detailed dashboard. */
function ViewToggle({ mode, onChange }: Readonly<{ mode: ViewMode; onChange: (m: ViewMode) => void }>) {
  return (
    <div className="segmented" role="group" aria-label={t('view.label')}>
      {(['simple', 'full'] as const).map((m) => (
        <button key={m} type="button" aria-pressed={mode === m} onClick={() => onChange(m)}>
          {m === 'simple' ? t('view.simple') : t('view.full')}
        </button>
      ))}
    </div>
  );
}

/** First visit: pick a view (and language) in one place. */
function ViewChooser({ onChoose }: Readonly<{ onChoose: (m: ViewMode) => void }>) {
  const { lang, setLang } = useLang();
  const options: Array<{ mode: ViewMode; title: string; desc: string; icon: ReactNode }> = [
    { mode: 'simple', title: t('view.simple'), desc: t('chooser.simpleDesc'), icon: Icon.rupee },
    { mode: 'full', title: t('view.full'), desc: t('chooser.fullDesc'), icon: Icon.bars },
  ];
  return (
    <section className="card mb-5 overflow-hidden border-l-2 border-l-accent" aria-labelledby="chooser-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="chooser-title" className="text-[15px] font-medium text-ink">
          {t('chooser.title')}
        </h2>
        <div className="flex items-center gap-2 text-xs text-muted">
          {t('chooser.language')}
          <div className="segmented">
            <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
              English
            </button>
            <button type="button" lang="ml" aria-pressed={lang === 'ml'} onClick={() => setLang('ml')}>
              മലയാളം
            </button>
          </div>
        </div>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {options.map((o) => (
          <button
            key={o.mode}
            type="button"
            onClick={() => onChoose(o.mode)}
            className="flex min-h-[72px] items-center gap-3 rounded border border-line-strong p-4 text-left hover:border-accent hover:bg-accent-soft"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent" aria-hidden>
              {o.icon}
            </span>
            <span>
              <span className="block text-[15px] font-medium text-ink">{o.title}</span>
              <span className="block text-[13px] text-muted">{o.desc}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Today() {
  const [mode, choose] = useViewMode();
  return (
    <>
      {mode === null ? (
        <ViewChooser onChoose={choose} />
      ) : (
        <div className="mb-3 flex justify-end">
          <ViewToggle mode={mode} onChange={choose} />
        </div>
      )}
      {mode === 'simple' ? <SimpleToday onShowDetails={() => choose('full')} /> : <Dashboard />}
    </>
  );
}
