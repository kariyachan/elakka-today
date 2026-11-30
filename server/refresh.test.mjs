import { describe, expect, it, vi } from 'vitest';
import { createRefreshHandler, createRefresher, MIN_GAP_MS } from './refresh.mjs';
import { isInAuctionWindow, nextAutoCheck, nightlyDue } from './schedule.mjs';

// IST = UTC + 5:30. 2026-11-30 is a Monday; 2026-12-06 is a Sunday.
const ist = (iso) => new Date(`${iso}+05:30`);
const quiet = { log: () => undefined, warn: () => undefined, error: () => undefined };

describe('schedule', () => {
  it('knows auction hours', () => {
    expect(isInAuctionWindow(ist('2026-11-30T09:29:00'))).toBe(false);
    expect(isInAuctionWindow(ist('2026-11-30T09:30:00'))).toBe(true);
    expect(isInAuctionWindow(ist('2026-11-30T20:10:00'))).toBe(true);
    expect(isInAuctionWindow(ist('2026-11-30T20:11:00'))).toBe(false);
    expect(isInAuctionWindow(ist('2026-12-06T12:00:00'))).toBe(false); // Sunday
  });

  it('schedules the next check 20 minutes after the last one inside the window', () => {
    const next = nextAutoCheck(ist('2026-11-30T12:05:00'), ist('2026-11-30T12:00:00'));
    expect(next?.toISOString()).toBe(ist('2026-11-30T12:20:00').toISOString());
  });

  it('runs straight away when overdue', () => {
    const now = ist('2026-11-30T12:30:00');
    expect(nextAutoCheck(now, ist('2026-11-30T12:00:00'))).toEqual(now);
  });

  it('waits for the next window outside auction hours', () => {
    expect(nextAutoCheck(ist('2026-11-30T22:00:00'), null)?.toISOString()).toBe(ist('2026-12-01T09:30:00').toISOString());
    expect(nextAutoCheck(ist('2026-12-05T21:00:00'), null)?.toISOString()).toBe(ist('2026-12-07T09:30:00').toISOString()); // Sat night → Mon
  });

  it('runs the nightly refresh once a day after 21:00', () => {
    expect(nightlyDue(ist('2026-11-30T20:59:00'), null)).toBe(false);
    expect(nightlyDue(ist('2026-11-30T21:00:00'), null)).toBe(true);
    expect(nightlyDue(ist('2026-11-30T23:00:00'), '2026-11-30')).toBe(false);
  });
});

describe('refresher', () => {
  function setup() {
    let clock = ist('2026-11-30T12:00:00');
    const sync = vi.fn(async () => ({ ok: true, at: clock.toISOString(), mode: 'quick', result: 'unchanged', added: 0, updated: 0 }));
    const refresher = createRefresher({ dataDir: 'unused', auto: true, sync, now: () => clock, log: quiet });
    return { refresher, sync, advance: (ms) => (clock = new Date(clock.getTime() + ms)) };
  }

  it('runs a manual check, then enforces the cooldown', async () => {
    const { refresher, sync, advance } = setup();
    expect((await refresher.trigger()).status).toBe('ok');
    const second = await refresher.trigger();
    expect(second.status).toBe('cooldown');
    expect(second.result?.result).toBe('unchanged');
    expect(sync).toHaveBeenCalledTimes(1);
    advance(MIN_GAP_MS + 1);
    expect((await refresher.trigger()).status).toBe('ok');
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it('shares one in-flight check between simultaneous requests', async () => {
    const { refresher, sync } = setup();
    const [a, b] = await Promise.all([refresher.trigger(), refresher.trigger()]);
    expect(a.status).toBe('ok');
    expect(b.status).toBe('ok');
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it('runs automatic checks every 20 minutes inside auction hours', async () => {
    const { refresher, sync, advance } = setup();
    await refresher.trigger();
    advance(10 * 60_000);
    await refresher.tick();
    expect(sync).toHaveBeenCalledTimes(1);
    advance(10 * 60_000);
    await refresher.tick();
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sync.mock.calls[1]?.[0]).toMatchObject({ trigger: 'auto', full: false });
  });

  it('records failures without throwing', async () => {
    const refresher = createRefresher({ dataDir: 'x', sync: async () => Promise.reject(new Error('boom')), log: quiet });
    const out = await refresher.trigger();
    expect(out.result).toMatchObject({ ok: false, result: 'failed', error: 'boom' });
  });
});

describe('refresh handler', () => {
  function call(handler, { method = 'POST', origin, host = 'localhost:5173' } = {}) {
    return new Promise((resolve) => {
      const res = {
        statusCode: 0,
        headers: {},
        setHeader(k, v) {
          this.headers[k] = v;
        },
        end(body) {
          resolve({ status: this.statusCode, body: JSON.parse(body) });
        },
      };
      handler({ method, headers: { origin, host } }, res);
    });
  }

  const refresher = () =>
    createRefresher({ dataDir: 'x', auto: false, sync: async () => ({ ok: true, at: '', mode: 'quick', result: 'unchanged', added: 0, updated: 0 }), log: quiet });

  it('refuses cross-origin POSTs', async () => {
    const r = await call(createRefreshHandler(refresher()), { origin: 'https://evil.example' });
    expect(r.status).toBe(403);
  });

  it('accepts same-origin POSTs and reports cooldown on repeats', async () => {
    const handler = createRefreshHandler(refresher());
    expect((await call(handler, { origin: 'http://localhost:5173' })).status).toBe(200);
    expect((await call(handler, { origin: 'http://localhost:5173' })).status).toBe(429);
  });

  it('returns status on GET and rejects other methods', async () => {
    const handler = createRefreshHandler(refresher());
    const get = await call(handler, { method: 'GET' });
    expect(get.status).toBe(200);
    expect(get.body.auto).toMatchObject({ enabled: false, intervalMinutes: 20 });
    expect((await call(handler, { method: 'DELETE' })).status).toBe(405);
  });
});
