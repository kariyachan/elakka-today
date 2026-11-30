import { createContext, lazy, useCallback, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';

// Notices when a newer build of the app has been deployed (GitHub Pages or the app server)
// and offers a reload. The build writes version.json; this page knows its own build id.

export const BUILD_ID: string = __BUILD_ID__;
export const BUILD_TIME: string = __BUILD_TIME__;

const VERSION_URL = `${import.meta.env.BASE_URL}version.json`;
const CHECK_INTERVAL_MS = 5 * 60_000;
const RELOAD_GUARD_KEY = 'elakka.chunkReloadAt';
const RELOAD_GUARD_MS = 60_000;

/** True if the deployed build differs from the one this page is running. */
export function isNewerBuild(current: string, deployed: unknown): boolean {
  return typeof deployed === 'string' && deployed.length > 0 && deployed !== current;
}

interface VersionValue {
  updateAvailable: boolean;
  reload: () => void;
  dismiss: () => void;
}

const VersionContext = createContext<VersionValue>({ updateAvailable: false, reload: () => undefined, dismiss: () => undefined });

export function VersionCheckProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [deployedId, setDeployedId] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      // Unique query string so CDN and browser caches can't hand back an old version.json.
      const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return; // dev server or older deployments have no version.json
      const body = (await res.json()) as { buildId?: unknown };
      if (isNewerBuild(BUILD_ID, body.buildId)) {
        setDeployedId(String(body.buildId));
        setUpdateAvailable(true);
      }
    } catch {
      // Offline or blocked: try again later.
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    void check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void check();
    }, CHECK_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  const reload = useCallback(() => window.location.reload(), []);
  const dismiss = useCallback(() => setDismissed(deployedId), [deployedId]);

  const value = useMemo(
    () => ({ updateAvailable: updateAvailable && dismissed !== deployedId, reload, dismiss }),
    [updateAvailable, dismissed, deployedId, reload, dismiss],
  );
  return <VersionContext.Provider value={value}>{children}</VersionContext.Provider>;
}

export function useVersionCheck(): VersionValue {
  return useContext(VersionContext);
}

/**
 * React.lazy that recovers from a deploy: if a page's code file has been replaced by a newer
 * build (old file names return 404), reload once to pick up the new build instead of crashing.
 */
export function lazyWithReload<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (err) {
      let last = 0;
      try {
        last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) ?? 0);
        sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      } catch {
        // storage blocked: fall through and reload anyway, guarded by the time check below
      }
      if (Date.now() - last > RELOAD_GUARD_MS) {
        window.location.reload();
        return new Promise<{ default: T }>(() => undefined); // keep the skeleton up while reloading
      }
      throw err;
    }
  });
}
