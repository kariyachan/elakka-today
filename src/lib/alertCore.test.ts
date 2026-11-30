import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decode } from '../data/DataProvider';
import type { AuctionFile } from '../data/types';
import { alertHit, fillAlertText, hitKey, latestDayPrice, readAlert, readSettings } from './alertCore';
import { latestComparison } from './analytics';

type Row = AuctionFile['rows'][number];
const row = (date: string, sold: number | null, avg: number | null, status: Row[9] = 'ok'): Row => ['id', date, 0, 1, 100, sold, 3000, 2000, avg, status];

describe('latestDayPrice', () => {
  it('weights by quantity sold on the latest day with valid rows', () => {
    const rows = [row('2026-11-28', 100, 2000), row('2026-11-30', 100, 3000), row('2026-11-30', 300, 2000), row('2026-12-01', 50, 9999, 'invalid')];
    expect(latestDayPrice(rows)).toEqual({ date: '2026-11-30', avg: 2250 });
  });

  it('has no average when nothing was sold, and no day without valid rows', () => {
    expect(latestDayPrice([row('2026-11-30', 0, 3000)])).toEqual({ date: '2026-11-30', avg: null });
    expect(latestDayPrice([row('2026-11-30', 10, 3000, 'duplicate')])).toBeNull();
    expect(latestDayPrice([])).toBeNull();
  });

  it('matches the figure the app shows, on the real data file', () => {
    const file = JSON.parse(readFileSync('public/data/auctions.json', 'utf8')) as AuctionFile;
    const shown = latestComparison(decode(file, []).valid)?.latest;
    const day = latestDayPrice(file.rows);
    expect(day?.date).toBe(shown?.key);
    expect(day?.avg).toBeCloseTo(shown?.avg ?? Number.NaN, 6);
  });
});

describe('alertHit', () => {
  const day = { date: '2026-11-30', avg: 2876.8 };

  it('compares the rounded rupee amount, inclusive', () => {
    expect(alertHit({ above: 2877, below: null }, day)).toEqual({ kind: 'above', target: 2877, avg: 2877, date: '2026-11-30' });
    expect(alertHit({ above: 2878, below: null }, day)).toBeNull();
    expect(alertHit({ above: null, below: 2877 }, day)?.kind).toBe('below');
    expect(alertHit({ above: null, below: 2876 }, day)).toBeNull();
  });

  it('does nothing without an alert or an average', () => {
    expect(alertHit(null, day)).toBeNull();
    expect(alertHit({ above: 1, below: null }, { date: '2026-11-30', avg: null })).toBeNull();
    expect(alertHit({ above: 1, below: null }, null)).toBeNull();
  });

  it('keys each auction day separately', () => {
    const a = alertHit({ above: 2800, below: null }, day);
    const b = alertHit({ above: 2800, below: null }, { ...day, date: '2026-12-01' });
    expect(a && hitKey(a)).toBe('2026-11-30|above|2800');
    expect(a && b && hitKey(a) !== hitKey(b)).toBe(true);
  });
});

describe('readAlert and readSettings', () => {
  it('accepts sensible alerts and rejects the rest', () => {
    expect(readAlert({ above: 3000, below: 2500 })).toEqual({ above: 3000, below: 2500 });
    expect(readAlert({ above: null, below: 2500 })).toEqual({ above: null, below: 2500 });
    expect(readAlert({ above: 2500, below: 3000 })).toBeNull();
    expect(readAlert({ above: -1, below: 'x' })).toBeNull();
    expect(readAlert({ above: 200_000, below: null })).toBeNull();
    expect(readAlert('3000')).toBeNull();
  });

  it('needs the alert and all three texts', () => {
    const text = { titleAbove: 'a', titleBelow: 'b', body: 'c' };
    expect(readSettings({ alert: { above: 3000, below: null }, text, notified: 'k' })).toEqual({ alert: { above: 3000, below: null }, text, notified: 'k' });
    expect(readSettings({ alert: { above: 3000, below: null }, text: { titleAbove: 'a' } })).toBeNull();
    expect(readSettings({ alert: null, text })).toBeNull();
  });
});

describe('fillAlertText', () => {
  it('fills price, target and date for the notification', () => {
    const hit = { kind: 'above', target: 3000, avg: 123456, date: '2026-11-30' } as const;
    expect(fillAlertText('{price} ≥ {target} on {date}', hit)).toBe('₹1,23,456 ≥ ₹3,000 on 30-11-2026');
  });
});
