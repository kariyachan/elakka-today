import { describe, expect, it } from 'vitest';
import { isNewerBuild } from './VersionCheck';

describe('isNewerBuild', () => {
  it('spots a different deployed build', () => {
    expect(isNewerBuild('aaa-1', 'bbb-2')).toBe(true);
  });

  it('ignores the same build and missing or malformed values', () => {
    expect(isNewerBuild('aaa-1', 'aaa-1')).toBe(false);
    expect(isNewerBuild('aaa-1', undefined)).toBe(false);
    expect(isNewerBuild('aaa-1', '')).toBe(false);
    expect(isNewerBuild('aaa-1', 42)).toBe(false);
  });
});
