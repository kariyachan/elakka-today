import { describe, expect, it } from 'vitest';
import { initials } from './ui';

describe('initials', () => {
  it.each([
    ['THE CARDAMOM PLANTERS MARKETING CO-OPERATIVE SOCIETY LIMITED', 'CP'],
    ['CLIMATE NATURAL SPICES PRIVATE LIMITED', 'CN'],
    ['Mas Enterprises, Vandanmettu', 'ME'],
    ['RNS SPICES', 'RS'],
    ['KOKO', 'K'],
  ])('%s → %s', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
