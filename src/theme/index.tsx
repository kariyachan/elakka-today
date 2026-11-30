import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Theme = 'light' | 'dark';

/** Must match the key read by the inline script in index.html. */
export const THEME_STORAGE_KEY = 'elakka.theme';
const META_COLORS: Record<Theme, string> = { light: '#ffffff', dark: '#181b20' };

/** An explicit choice wins; otherwise follow the device setting. */
export function resolveTheme(stored: string | null, systemPrefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return systemPrefersDark ? 'dark' : 'light';
}

function readStored(): Theme | null {
  try {
    const v = globalThis.localStorage?.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null; // storage blocked
  }
}

function systemQuery(): MediaQueryList | null {
  return typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia('(prefers-color-scheme: dark)') : null;
}

function applyToDocument(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[theme]);
}

/** Read a colour token from CSS, e.g. cssVar('--color-muted'). Falls back outside the browser. */
export function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => undefined });

export function ThemeProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [explicit, setExplicit] = useState<Theme | null>(readStored);
  const [systemDark, setSystemDark] = useState(() => systemQuery()?.matches ?? false);
  const theme = explicit ?? (systemDark ? 'dark' : 'light');

  // Follow device changes while the visitor hasn't picked a theme. Colours are applied
  // before re-rendering so charts rebuilt by the remount read the new palette.
  useEffect(() => {
    const query = systemQuery();
    if (!query) return;
    const onChange = (e: MediaQueryListEvent) => {
      if (!readStored()) applyToDocument(e.matches ? 'dark' : 'light');
      setSystemDark(e.matches);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => applyToDocument(theme), [theme]);

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    try {
      globalThis.localStorage?.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice still applies for this visit.
    }
    applyToDocument(next); // before re-render, so charts read the new colours
    setExplicit(next);
  }, [theme]);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  // Keyed so charts and other colour-dependent views redraw with the new palette.
  return (
    <ThemeContext.Provider value={value}>
      <Fragment key={theme}>{children}</Fragment>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
