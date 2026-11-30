import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDataUpdate } from './DataProvider';

// Talks to the server's /api/refresh endpoint ("Check now" + automatic 20-minute checks).
// On plain static hosting the endpoint doesn't exist; `available` is then false and the
// UI hides the controls, while the app keeps reading the published data files.

export interface RefreshResult {
  ok: boolean;
  at: string;
  trigger?: 'manual' | 'auto' | 'cli';
  mode: 'quick' | 'full' | null;
  result: 'updated' | 'unchanged' | 'failed';
  added: number;
  updated: number;
  error?: string;
}

export interface RefreshStatus {
  running: boolean;
  last: RefreshResult | null;
  cooldownUntil: string | null;
  auto: { enabled: boolean; intervalMinutes: number; window: string; nextAt: string | null };
}

export type CheckNotice =
  | { kind: 'none' }
  | { kind: 'added'; n: number }
  | { kind: 'failed' }
  | { kind: 'cooldown'; seconds: number };

interface LiveFetchValue {
  /** null while unknown, false on static hosting without the endpoint. */
  available: boolean | null;
  status: RefreshStatus | null;
  checking: boolean;
  /** Seconds until "Check now" can hit the source again (0 if ready). */
  secondsLeft: number;
  notice: (CheckNotice & { id: number }) | null;
  checkNow: () => Promise<void>;
  dismissNotice: () => void;
}

const ENDPOINT = `${import.meta.env.BASE_URL}api/refresh`;
const STATUS_POLL_MS = 60_000;

const LiveFetchContext = createContext<LiveFetchValue>({
  available: null,
  status: null,
  checking: false,
  secondsLeft: 0,
  notice: null,
  checkNow: async () => undefined,
  dismissNotice: () => undefined,
});

function isStatus(v: unknown): v is RefreshStatus {
  return typeof v === 'object' && v !== null && 'auto' in v && 'running' in v;
}

function secondsUntil(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 1000));
}

/** Decide which notice to show after a "Check now" response. */
export function noticeFor(httpStatus: number, body: { status?: string; result?: RefreshResult | null; cooldownUntil?: string | null }): CheckNotice {
  if (httpStatus === 429 || body.status === 'cooldown') return { kind: 'cooldown', seconds: secondsUntil(body.cooldownUntil) };
  const r = body.result;
  if (!r || !r.ok) return { kind: 'failed' };
  const n = (r.added ?? 0) + (r.updated ?? 0);
  return n > 0 ? { kind: 'added', n } : { kind: 'none' };
}

export function LiveFetchProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { checkForUpdates, dismissUpdate } = useDataUpdate();
  const [available, setAvailable] = useState<boolean | null>(null);
  const [status, setStatus] = useState<RefreshStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<LiveFetchValue['notice']>(null);
  // Bumped once a second during a cooldown so the countdown re-renders.
  const [, setTick] = useState(0);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT, { cache: 'no-store' });
      const body: unknown = res.ok ? await res.json() : null;
      if (isStatus(body)) {
        setStatus(body);
        setAvailable(true);
      } else {
        setAvailable(false);
      }
    } catch {
      setAvailable((prev) => (prev === true ? true : false)); // keep controls if a single poll fails
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadStatus();
    }, STATUS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadStatus]);

  // Tick once a second only while a cooldown is counting down.
  const cooldownActive = secondsUntil(status?.cooldownUntil) > 0;
  useEffect(() => {
    if (!cooldownActive) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownActive]);

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', cache: 'no-store', headers: { Accept: 'application/json' } });
      const body = (await res.json().catch(() => ({}))) as { status?: string; result?: RefreshResult | null } & Partial<RefreshStatus>;
      if (isStatus(body)) setStatus(body);
      const next = noticeFor(res.status, body);
      if (next.kind === 'added') {
        await checkForUpdates();
        dismissUpdate(); // the check notice already says what changed
      } else if (next.kind === 'none') {
        await checkForUpdates(); // refresh "last checked"
      }
      setNotice({ ...next, id: Date.now() });
    } catch {
      setNotice({ kind: 'failed', id: Date.now() });
    } finally {
      setChecking(false);
    }
  }, [checkForUpdates, dismissUpdate]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const secondsLeft = secondsUntil(status?.cooldownUntil);

  const value = useMemo(
    () => ({ available, status, checking: checking || Boolean(status?.running), secondsLeft, notice, checkNow, dismissNotice }),
    [available, status, checking, secondsLeft, notice, checkNow, dismissNotice],
  );
  return <LiveFetchContext.Provider value={value}>{children}</LiveFetchContext.Provider>;
}

export function useLiveFetch(): LiveFetchValue {
  return useContext(LiveFetchContext);
}
