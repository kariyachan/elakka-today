import { afterEach, describe, expect, it } from 'vitest';
import { readViewMode } from './viewMode';

// Minimal localStorage stand-in for the node test environment.
const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;

describe('readViewMode', () => {
  afterEach(() => store.clear());

  it('is null until the visitor chooses (so the chooser shows)', () => {
    expect(readViewMode()).toBeNull();
  });

  it('reads a saved choice and ignores anything else', () => {
    store.set('elakka.view', 'simple');
    expect(readViewMode()).toBe('simple');
    store.set('elakka.view', 'full');
    expect(readViewMode()).toBe('full');
    store.set('elakka.view', 'huge');
    expect(readViewMode()).toBeNull();
  });
});
