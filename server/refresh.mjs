// "Check now" and automatic 20-minute checks, shared by the production server and the
// Vite dev server. However many people press "Check now", the source is hit at most once
// per MIN_GAP_MS, and only one check runs at a time.

import { runSync } from '../scripts/lib/sync.mjs';
import { AUTO_INTERVAL_MIN, istParts, nextAutoCheck, nightlyDue } from './schedule.mjs';

/** Minimum time between two requests to the source, whoever triggers them. */
export const MIN_GAP_MS = 2 * 60_000;
const TICK_MS = 60_000;

/**
 * @param {{
 *   dataDir: string,
 *   auto?: boolean,
 *   sync?: typeof runSync,
 *   now?: () => Date,
 *   log?: Pick<Console, 'log' | 'warn' | 'error'>,
 * }} options
 */
export function createRefresher({ dataDir, auto = true, sync = runSync, now = () => new Date(), log = console }) {
  let running = null; // in-flight promise
  let last = null; // last result
  let lastSourceCheckAt = null;
  let lastNightlyKey = null;
  let timer = null;

  function cooldownUntil() {
    return lastSourceCheckAt ? new Date(lastSourceCheckAt.getTime() + MIN_GAP_MS) : null;
  }

  async function run(trigger, full = false) {
    if (running) return running;
    lastSourceCheckAt = now();
    running = (async () => {
      try {
        last = { trigger, ...(await sync({ dataDir, full, trigger, log })) };
      } catch (err) {
        last = { trigger, ok: false, at: now().toISOString(), result: 'failed', added: 0, updated: 0, error: String(err?.message ?? err) };
      } finally {
        running = null;
      }
      const summary = last.ok ? `${last.result} (${last.mode}), ${last.added} added, ${last.updated} updated` : `failed: ${last.error}`;
      log.log(`[refresh] ${trigger} check ${summary}`);
      return last;
    })();
    return running;
  }

  /**
   * Manual "Check now". Returns `{ status: 'ok', result }`, or `{ status: 'cooldown', result }`
   * with the previous result if the source was checked less than MIN_GAP_MS ago.
   */
  async function trigger() {
    if (running) return { status: 'ok', result: await running };
    const until = cooldownUntil();
    if (until && until > now()) return { status: 'cooldown', result: last };
    return { status: 'ok', result: await run('manual') };
  }

  async function tick() {
    if (running) return;
    const at = now();
    if (nightlyDue(at, lastNightlyKey)) {
      lastNightlyKey = istParts(at).dateKey;
      await run('auto', true);
      return;
    }
    const due = nextAutoCheck(at, lastSourceCheckAt);
    if (due && due <= at) await run('auto');
  }

  function start() {
    if (!auto || timer) return;
    // Treat start-up as "just checked" so restarts don't hit the source immediately;
    // the first automatic check follows 20 minutes later (inside auction hours).
    lastSourceCheckAt ??= now();
    lastNightlyKey ??= istParts(now()).minutes >= 21 * 60 ? istParts(now()).dateKey : null;
    timer = setInterval(() => {
      tick().catch((err) => log.error('[refresh] automatic check error', err));
    }, TICK_MS);
    timer.unref?.();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function status() {
    const until = cooldownUntil();
    const at = now();
    return {
      running: Boolean(running),
      last,
      cooldownUntil: until && until > at ? until.toISOString() : null,
      auto: {
        enabled: auto,
        intervalMinutes: AUTO_INTERVAL_MIN,
        window: 'Mon–Sat 09:30–20:10 IST',
        nextAt: auto ? (nextAutoCheck(at, lastSourceCheckAt)?.toISOString() ?? null) : null,
      },
    };
  }

  return { trigger, status, start, stop, tick };
}

/**
 * Minimal request handler for /api/refresh, usable from node:http and Vite middleware.
 * GET returns status; POST runs "Check now". POST requests from other sites are refused.
 */
export function createRefreshHandler(refresher) {
  return async function handle(req, res) {
    const send = (code, body) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(body));
    };

    if (req.method === 'GET') return send(200, refresher.status());
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return send(405, { error: 'Method not allowed' });
    }

    // Same-origin only: a browser on another site can't make visitors trigger checks.
    const origin = req.headers.origin;
    if (origin) {
      let originHost = null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      if (originHost !== req.headers.host) return send(403, { error: 'Cross-origin request refused' });
    }

    const outcome = await refresher.trigger();
    return send(outcome.status === 'cooldown' ? 429 : 200, { ...outcome, ...refresher.status() });
  };
}
