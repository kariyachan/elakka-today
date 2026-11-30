import { describe, expect, it } from 'vitest';
import { healthOf } from './DataStatus';

const NOW = Date.parse('2026-11-30T12:00:00Z');

describe('healthOf', () => {
  it('is up to date after a recent successful check', () => {
    expect(healthOf({ status: { checkedAt: '2026-11-30T11:40:00Z', result: 'unchanged' } }, NOW)).toBe('ok');
  });

  it('flags data not checked for more than a day', () => {
    expect(healthOf({ status: { checkedAt: '2026-11-29T08:00:00Z', result: 'updated' } }, NOW)).toBe('stale');
  });

  it('reports a failed last check', () => {
    expect(healthOf({ status: { checkedAt: '2026-11-30T11:40:00Z', result: 'failed' } }, NOW)).toBe('failed');
  });

  it('is unknown without a status file', () => {
    expect(healthOf({ status: null }, NOW)).toBe('unknown');
  });
});
