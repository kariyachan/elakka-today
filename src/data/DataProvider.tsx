import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getAlert, notificationPermission } from '../pwa/alerts';
import type { AuctionData, AuctionFile, AuctionRecord, SyncLogEntry, SyncStatus } from './types';

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: AuctionData };

interface ContextValue {
  state: State;
  /** Set when newer results were loaded while the page was open. */
  update: { latestAuctionDate: string | null; at: string } | null;
  dismissUpdate: () => void;
  /** Re-read status.json now and reload the data if results changed. Resolves true if they did. */
  checkForUpdates: () => Promise<boolean>;
}

/** How often an open page checks status.json for newly published results. */
export const POLL_INTERVAL_MS = 5 * 60_000;

const DataContext = createContext<ContextValue>({ state: { kind: 'loading' }, update: null, dismissUpdate: () => undefined, checkForUpdates: async () => false });

export function isValid(r: AuctionRecord): boolean {
  return r.status === 'ok' || r.status === 'cleaned';
}

export function decode(file: AuctionFile, syncLog: SyncLogEntry[], status: SyncStatus | null = null): AuctionData {
  const all: AuctionRecord[] = file.rows.map(([id, date, a, lots, arrived, sold, max, min, avg, recordStatus, issues]) => ({
    id,
    date,
    auctioneer: file.auctioneers[a] ?? 'Unknown',
    lots,
    arrived,
    sold,
    max,
    min,
    avg,
    status: recordStatus,
    issues: issues ?? [],
    seenAt: file.seenAt?.[id],
  }));
  return {
    source: file.source,
    fetchedAt: file.fetchedAt,
    lastChangedAt: file.lastChangedAt,
    counts: file.counts,
    auctioneers: file.auctioneers,
    all,
    valid: all.filter(isValid),
    syncLog,
    status,
  };
}

/** When the source was last checked: the status file if present, else the data file. */
export function lastCheckedAt(data: AuctionData): string {
  return data.status?.checkedAt ?? data.fetchedAt;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  return (await res.json()) as T;
}

const base = import.meta.env.BASE_URL;
const getStatus = () => getJson<SyncStatus>(`${base}data/status.json`).catch(() => null);

/** Development only: `?slow=3000` delays the data load so loading states can be reviewed. Removed from production builds. */
async function devDelay(): Promise<void> {
  if (!import.meta.env.DEV) return;
  const ms = Number(new URLSearchParams(globalThis.location?.search).get('slow'));
  if (ms > 0) await new Promise((r) => setTimeout(r, Math.min(ms, 30_000)));
}

async function loadAll(): Promise<AuctionData> {
  await devDelay();
  const [file, log, status] = await Promise.all([
    getJson<AuctionFile>(`${base}data/auctions.json`),
    getJson<{ entries: SyncLogEntry[] }>(`${base}data/sync-log.json`).catch(() => ({ entries: [] })),
    getStatus(),
  ]);
  return decode(file, log.entries, status);
}

export function DataProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [update, setUpdate] = useState<ContextValue['update']>(null);
  const loaded = useRef<AuctionData | null>(null);
  /** The status file's lastChangedAt we last acted on, so one change triggers one reload. */
  const seenChange = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    loadAll()
      .then((data) => {
        if (cancelled) return;
        loaded.current = data;
        seenChange.current = data.status?.lastChangedAt ?? data.lastChangedAt;
        setState({ kind: 'ready', data });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const busy = useRef(false);
  const lastPoll = useRef(Date.now());

  // Read the small status file; reload the full data only when it says results changed.
  // A failed check keeps showing the data already loaded (NFR-002).
  const checkForUpdates = useCallback(async (): Promise<boolean> => {
    const current = loaded.current;
    if (!current || busy.current) return false;
    busy.current = true;
    lastPoll.current = Date.now();
    try {
      const status = await getStatus();
      if (!status) return false;
      if (status.lastChangedAt && status.lastChangedAt !== seenChange.current) {
        seenChange.current = status.lastChangedAt;
        const next = await loadAll();
        loaded.current = next;
        setState({ kind: 'ready', data: next });
        if (next.lastChangedAt !== current.lastChangedAt) {
          setUpdate({ latestAuctionDate: next.valid[0]?.date ?? null, at: new Date().toISOString() });
          return true;
        }
      } else if (status.checkedAt !== current.status?.checkedAt) {
        const next = { ...current, status };
        loaded.current = next;
        setState({ kind: 'ready', data: next });
      }
      return false;
    } catch {
      return false; // the next check will try again
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      // In the background only when a price alert could send a notification.
      const alertWanted = getAlert() !== null && notificationPermission() === 'granted';
      if (document.visibilityState === 'visible' || alertWanted) void checkForUpdates();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPoll.current >= POLL_INTERVAL_MS) void checkForUpdates();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkForUpdates]);

  const dismissUpdate = useCallback(() => setUpdate(null), []);
  const value = useMemo(() => ({ state, update, dismissUpdate, checkForUpdates }), [state, update, dismissUpdate, checkForUpdates]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useDataState(): State {
  return useContext(DataContext).state;
}

export function useDataUpdate(): Pick<ContextValue, 'update' | 'dismissUpdate' | 'checkForUpdates'> {
  const { update, dismissUpdate, checkForUpdates } = useContext(DataContext);
  return { update, dismissUpdate, checkForUpdates };
}

/** For pages rendered inside <DataGate>, where data is guaranteed to be loaded. */
export function useAuctionData(): AuctionData {
  const { state } = useContext(DataContext);
  if (state.kind !== 'ready') throw new Error('useAuctionData used before data loaded');
  return state.data;
}
