import { useMemo, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useDataState } from '../data/DataProvider';
import { useLiveFetch } from '../data/LiveFetch';
import { t, useLang, type MessageKey } from '../i18n';
import { useTheme } from '../theme';
import { latestComparison } from '../lib/analytics';
import { formatPrice } from '../lib/format';
import { arrowOf, toneClass } from './ui';

interface NavItem {
  to: string;
  label: MessageKey;
  end?: boolean;
  icon: ReactNode;
}

const ICON = 'h-5 w-5';
const NAV: NavItem[] = [
  {
    to: '/',
    label: 'nav.today',
    end: true,
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M3 12l9-8 9 8M5 10v10h14V10" />
      </svg>
    ),
  },
  {
    to: '/results',
    label: 'nav.auctions',
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M4 6h16M4 12h16M4 18h10" />
      </svg>
    ),
  },
  {
    to: '/auctioneers',
    label: 'nav.compare',
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M6 20V10M12 20V4M18 20v-7" />
      </svg>
    ),
  },
  {
    to: '/history',
    label: 'nav.history',
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <path d="M3 17l5-5 4 3 8-8" />
        <path d="M14 7h6v6" />
      </svg>
    ),
  },
  {
    to: '/data',
    label: 'nav.sources',
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7.5v.5" />
      </svg>
    ),
  },
];

function useLatest() {
  const state = useDataState();
  return useMemo(() => (state.kind === 'ready' ? latestComparison(state.data.valid) : null), [state]);
}

/** Ticker-style figures for the latest published auction (labelled so they aren't read as live). */
function Tickers() {
  const latest = useLatest();
  if (!latest || latest.latest.avg === null) return null;
  const { changePct } = latest;
  return (
    <div className="hidden items-center gap-6 text-xs lg:flex" title={t('header.pillTitle')}>
      <div className="flex items-baseline gap-2">
        <span className="text-muted">{t('header.avg')}</span>
        <span className={`tabular-nums ${toneClass(changePct)}`}>{formatPrice(latest.latest.avg)}</span>
        {changePct !== null && (
          <span className={`tabular-nums ${toneClass(changePct)}`}>
            {arrowOf(changePct)} {Math.abs(changePct).toFixed(2)}%
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-muted">{t('header.high')}</span>
        <span className="text-ink tabular-nums">{formatPrice(latest.latest.max)}</span>
      </div>
    </div>
  );
}

/** Compact price chip for small screens. */
function MobilePrice() {
  const latest = useLatest();
  if (!latest || latest.latest.avg === null) return null;
  const { changePct } = latest;
  return (
    <Link to="/" className="flex items-baseline gap-1.5 text-xs tabular-nums lg:hidden" title={t('header.pillTitle')}>
      <span className="text-ink">{formatPrice(latest.latest.avg, false)}</span>
      {changePct !== null && (
        <span className={toneClass(changePct)}>
          {arrowOf(changePct)}
          {Math.abs(changePct).toFixed(2)}%
        </span>
      )}
    </Link>
  );
}

function LanguageToggle() {
  const { lang, setLang } = useLang();
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'ml' : 'en')}
      aria-label={t('lang.label')}
      lang={lang === 'en' ? 'ml' : 'en'}
      className="rounded-[3px] border border-line-strong px-2 py-1 text-xs text-body hover:bg-hover"
    >
      {t('lang.switchTo')}
    </button>
  );
}

/** Asks the server to check the Spices Board now. Hidden on static hosting without the endpoint. */
function CheckNowButton() {
  const { available, checking, secondsLeft, checkNow } = useLiveFetch();
  if (!available) return null;
  const waiting = secondsLeft > 0 && !checking;
  let label = t('live.checkTitle');
  if (checking) label = t('live.checking');
  else if (waiting) label = t('live.wait', { s: secondsLeft });
  return (
    <button
      type="button"
      onClick={() => void checkNow()}
      disabled={checking || waiting}
      aria-label={label}
      title={label}
      className="relative rounded-[3px] border border-line-strong p-1.5 text-body hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <svg viewBox="0 0 24 24" className={`h-4 w-4 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <path d="M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9" />
        <path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2" />
      </svg>
    </button>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const label = theme === 'dark' ? t('theme.toLight') : t('theme.toDark');
  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className="rounded-[3px] border border-line-strong p-1.5 text-body hover:bg-hover">
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
        </svg>
      )}
    </button>
  );
}

function Logo() {
  return (
    <Link to="/" className="flex min-w-0 shrink items-center gap-2" aria-label={t('header.home', { name: t('app.name') })}>
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-6 w-6" />
      <span className="truncate text-[15px] font-semibold tracking-tight text-ink">{t('app.name')}</span>
    </Link>
  );
}

export function AppHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="flex h-14 items-center gap-3 px-3 sm:gap-6 sm:px-4">
        <Logo />
        <Tickers />
        <nav aria-label={t('nav.main')} className="ml-auto hidden h-full md:block">
          <ul className="flex h-full items-stretch">
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex h-full items-center border-b-2 px-3.5 text-[13px] ${
                      isActive ? 'border-accent text-accent' : 'border-transparent text-body hover:text-accent'
                    }`
                  }
                >
                  {t(item.label)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3 md:ml-0">
          <MobilePrice />
          <CheckNowButton />
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </div>
    </header>
  );
}

/** App-style bottom tab bar for phones. */
export function BottomNav() {
  return (
    <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {NAV.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[11px] leading-tight ${isActive ? 'text-accent' : 'text-muted hover:text-body'}`
              }
            >
              {item.icon}
              <span className="max-w-full truncate px-1">{t(item.label)}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
