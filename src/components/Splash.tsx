import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useDataState } from '../data/DataProvider';
import { t } from '../i18n';

/** Keep the splash up at least this long so the animation doesn't just flash. */
const MIN_VISIBLE_MS = 900;
/** On slow connections, hand over to page skeletons after this long instead of blocking. */
const MAX_VISIBLE_MS = 1800;
const FADE_MS = 450;

const POD = 'M0,0 C13,8 14,40 0,52 C-14,40 -13,8 0,0 Z';
const RIDGE_L = 'M0,2 C-6,14 -6,38 0,50';
const RIDGE_R = 'M0,2 C6,14 6,38 0,50';

/** One green cardamom pod hanging from the sprig at (x, y), tilted and swaying. */
function Pod({ x, y, tilt, delay }: Readonly<{ x: number; y: number; tilt: number; delay: number }>) {
  const style = { '--tilt': `${tilt}deg`, animationDelay: `${delay}s` } as CSSProperties;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="splash-pod" style={style}>
        <path d={POD} fill="#9ccc65" stroke="#5e8f32" strokeWidth="1.5" />
        <path d={RIDGE_L} fill="none" stroke="#6f9f3c" strokeWidth="1" opacity="0.7" />
        <path d={RIDGE_R} fill="none" stroke="#6f9f3c" strokeWidth="1" opacity="0.7" />
        <ellipse cx="-4" cy="18" rx="2.5" ry="9" fill="#ffffff" opacity="0.35" />
      </g>
    </g>
  );
}

function CardamomSprig() {
  return (
    <svg viewBox="0 0 180 150" className="h-44 w-52" aria-hidden>
      {/* leaf */}
      <path d="M92 20 C130 8 162 22 170 48 C140 52 108 42 92 20 Z" fill="#3f8a4b" opacity="0.18" />
      <path d="M92 20 C122 26 146 36 168 47" fill="none" stroke="#3f8a4b" strokeWidth="1" opacity="0.35" />
      {/* stem */}
      <path d="M30 26 C60 14 110 14 150 30" fill="none" stroke="#5e8f32" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M58 19 L56 36 M90 15 L90 30 M122 19 L124 36" stroke="#5e8f32" strokeWidth="1.5" strokeLinecap="round" />
      <Pod x={56} y={36} tilt={14} delay={0} />
      <Pod x={90} y={30} tilt={0} delay={0.25} />
      <Pod x={124} y={36} tilt={-14} delay={0.5} />
      {/* seeds popping in turn, like a loading indicator */}
      {[72, 90, 108].map((cx, i) => (
        <ellipse key={cx} className="splash-seed fill-seed" style={{ animationDelay: `${i * 0.2}s` }} cx={cx} cy={134} rx="4.5" ry="3.6" />
      ))}
    </svg>
  );
}

/**
 * Full-screen cardamom splash for the first moments of a visit. It fades once the data
 * has loaded, or after MAX_VISIBLE_MS, when page skeletons take over until the data arrives.
 * It sits outside the language-keyed tree, so switching language doesn't replay it.
 */
export function SplashGate() {
  const state = useDataState();
  const shownAt = useRef(Date.now());
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show');
  const [timedOut, setTimedOut] = useState(false);
  const canHide = state.kind !== 'loading' || timedOut;

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), MAX_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!canHide || phase !== 'show') return;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt.current));
    const timer = window.setTimeout(() => setPhase('fade'), wait);
    return () => window.clearTimeout(timer);
  }, [canHide, phase]);

  // Separate step so the phase change above doesn't cancel the removal.
  useEffect(() => {
    if (phase !== 'fade') return;
    const timer = window.setTimeout(() => setPhase('gone'), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === 'gone') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('splash.loading')}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-surface transition-opacity ease-out ${
        phase === 'fade' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <CardamomSprig />
      <div className="splash-fade-up mt-4 text-center" style={{ animationDelay: '0.15s' }}>
        <div className="text-xl font-semibold tracking-tight text-ink">{t('app.name')}</div>
        <div className="mt-1 text-[13px] text-muted">{t('app.tagline')}</div>
      </div>
      <div className="splash-fade-up mt-6 h-0.5 w-40 overflow-hidden rounded-full bg-leaf-soft" style={{ animationDelay: '0.3s' }}>
        <div className="splash-bar h-full w-2/5 rounded-full bg-leaf" />
      </div>
      <p className="splash-fade-up mt-3 text-xs text-muted" style={{ animationDelay: '0.45s' }}>
        {t('splash.loading')}
      </p>
    </div>
  );
}
