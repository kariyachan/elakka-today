import { describe, expect, it } from 'vitest';
import { parseAlertForm } from './alertForm';

describe('parseAlertForm', () => {
  it('accepts one or both prices, rounded to the rupee', () => {
    expect(parseAlertForm('3,000', '')).toEqual({ above: 3000, below: null });
    expect(parseAlertForm('', '2499.6')).toEqual({ above: null, below: 2500 });
    expect(parseAlertForm('3000', '2500')).toEqual({ above: 3000, below: 2500 });
  });

  it('says which input is wrong', () => {
    expect(parseAlertForm('', ' ')).toBe('empty');
    expect(parseAlertForm('abc', '')).toBe('above');
    expect(parseAlertForm('0', '')).toBe('above');
    expect(parseAlertForm('', '1,00,001')).toBe('below');
    expect(parseAlertForm('2500', '2500')).toBe('order');
  });
});
