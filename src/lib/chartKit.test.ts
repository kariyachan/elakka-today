import { describe, expect, it } from 'vitest';
import { escapeHtml, signedPct, toneOfChange, tooltipCard, verticalGradient, withAlpha } from './chartKit';

describe('chartKit', () => {
  it('converts hex colours to rgba', () => {
    expect(withAlpha('#3a7bd5', 0.5)).toBe('rgba(58, 123, 213, 0.5)');
    expect(withAlpha('#fff', 1)).toBe('rgba(255, 255, 255, 1)');
    expect(withAlpha('hsl(10 20% 30%)', 0.5)).toBe('hsl(10 20% 30%)');
  });

  it('builds a vertical gradient', () => {
    const g = verticalGradient('#000000', 0.3);
    expect(g.colorStops[0]?.color).toBe('rgba(0, 0, 0, 0.3)');
    expect(g.colorStops[1]?.color).toBe('rgba(0, 0, 0, 0)');
  });

  it('escapes text in tooltips', () => {
    expect(escapeHtml('<b>"A&B"</b>')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
    const html = tooltipCard('<script>', [{ label: 'x', value: '<img>' }]);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img>');
  });

  it('formats signed percentages and tones', () => {
    expect(signedPct(1.234)).toBe('▲ 1.23%');
    expect(signedPct(-0.5)).toBe('▼ 0.50%');
    expect(signedPct(null)).toBe('');
    expect(toneOfChange(-1)).toBe('down');
    expect(toneOfChange(null)).toBe('muted');
  });
});
