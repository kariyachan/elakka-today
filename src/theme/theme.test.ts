import { describe, expect, it } from 'vitest';
import { cssVar, resolveTheme } from './index';

describe('resolveTheme', () => {
  it('uses an explicit choice over the device setting', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('follows the device setting when nothing is stored', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
    expect(resolveTheme('blue', true)).toBe('dark');
  });

  it('falls back outside the browser', () => {
    expect(cssVar('--color-accent', '#3a7bd5')).toBe('#3a7bd5');
  });
});
