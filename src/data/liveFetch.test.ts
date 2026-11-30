import { describe, expect, it } from 'vitest';
import { noticeFor } from './LiveFetch';

const ok = { ok: true, at: '', mode: 'quick' as const, result: 'unchanged' as const, added: 0, updated: 0 };

describe('noticeFor', () => {
  it('reports no new results', () => {
    expect(noticeFor(200, { status: 'ok', result: ok })).toEqual({ kind: 'none' });
  });

  it('counts new and corrected results', () => {
    expect(noticeFor(200, { status: 'ok', result: { ...ok, mode: 'full', result: 'updated', added: 2, updated: 1 } })).toEqual({ kind: 'added', n: 3 });
  });

  it('reports failures', () => {
    expect(noticeFor(200, { status: 'ok', result: { ...ok, ok: false, result: 'failed', error: 'x' } })).toEqual({ kind: 'failed' });
    expect(noticeFor(500, {})).toEqual({ kind: 'failed' });
  });

  it('reports the cooldown with seconds left', () => {
    const until = new Date(Date.now() + 61_000).toISOString();
    const n = noticeFor(429, { status: 'cooldown', result: ok, cooldownUntil: until });
    expect(n.kind).toBe('cooldown');
    expect(n.kind === 'cooldown' && n.seconds).toBeGreaterThanOrEqual(60);
  });
});
