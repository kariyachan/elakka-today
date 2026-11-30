import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type MessageKey, type Messages } from './en';
import { ml } from './ml';

export type Lang = 'en' | 'ml';
export type { MessageKey };

const DICTIONARIES: Record<Lang, Messages> = { en, ml };
const STORAGE_KEY = 'elakka.lang';

function readStoredLang(): Lang | null {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return v === 'en' || v === 'ml' ? v : null;
  } catch {
    return null; // storage blocked (private mode etc.)
  }
}

function initialLang(): Lang {
  const stored = readStoredLang();
  if (stored) return stored;
  const browser = globalThis.navigator?.language ?? '';
  return browser.toLowerCase().startsWith('ml') ? 'ml' : 'en';
}

// Module-level language so plain functions (formatters, chart labels) can translate
// without a hook. The provider below keeps it in sync and remounts the UI on change.
let current: Lang = initialLang();

export function getLang(): Lang {
  return current;
}

/** For tests. */
export function setLangForTests(lang: Lang): void {
  current = lang;
}

type Vars = Record<string, string | number>;

function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Translate a key into the current language, filling {placeholders}. Falls back to English. */
export function t(key: MessageKey, vars?: Vars): string {
  return fill(DICTIONARIES[current][key] ?? en[key], vars);
}

type PluralBase = {
  [K in MessageKey]: K extends `${infer B}_one` ? B : never;
}[MessageKey];

/** Translate a count-dependent key: picks `<base>_one` or `<base>_other` and fills {n}. */
export function tn(base: PluralBase, n: number, vars?: Vars): string {
  const key = `${base}_${n === 1 ? 'one' : 'other'}` as MessageKey;
  return t(key, { n: n.toLocaleString('en-IN'), ...vars });
}

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: current, setLang: () => undefined });

export function LanguageProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [lang, setLangState] = useState<Lang>(current);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${t('app.name')} · ${t('app.tagline')}`;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    current = next;
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice still applies for this visit.
    }
    setLangState(next);
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  // Keyed so every page re-renders and recomputes its memoised labels in the new language.
  return (
    <LangContext.Provider value={value}>
      <Fragment key={lang}>{children}</Fragment>
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
