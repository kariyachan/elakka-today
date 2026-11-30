// Small helpers for the premium chart look: translucent colours, gradients and
// a card-style tooltip that follows the app's light/dark theme tokens.

/** `#rgb` / `#rrggbb` → `rgba(r, g, b, alpha)`. Other colour formats are returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.trim().replace('#', '');
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return color;
  const n = Number.parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Top-to-bottom fade, for the area under a line. Plain object, so ECharts needn't be imported. */
export function verticalGradient(color: string, top = 0.28, bottom = 0) {
  return {
    type: 'linear',
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: withAlpha(color, top) },
      { offset: 1, color: withAlpha(color, bottom) },
    ],
  };
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

export interface TooltipRow {
  label: string;
  value: string;
  /** Series colour shown as a dot before the label. */
  dot?: string;
  tone?: 'up' | 'down' | 'muted';
  strong?: boolean;
}

const TONE_VAR = { up: 'var(--color-up)', down: 'var(--color-down)', muted: 'var(--color-muted)' } as const;

/** HTML for a compact tooltip card: a title, label/value rows and an optional footer. All text is escaped. */
export function tooltipCard(title: string, rows: TooltipRow[], footer?: string): string {
  const body = rows
    .map((r) => {
      const dot = r.dot ? `<span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:${escapeHtml(r.dot)};margin-right:6px"></span>` : '';
      const colour = r.tone ? TONE_VAR[r.tone] : 'var(--color-ink)';
      const weight = r.strong ? 600 : 400;
      return `<div style="display:flex;justify-content:space-between;gap:16px;line-height:1.7">
        <span style="color:var(--color-muted)">${dot}${escapeHtml(r.label)}</span>
        <span style="color:${colour};font-weight:${weight};font-variant-numeric:tabular-nums">${escapeHtml(r.value)}</span>
      </div>`;
    })
    .join('');
  const foot = footer ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid var(--color-line);color:var(--color-muted);font-size:11px">${escapeHtml(footer)}</div>` : '';
  return `<div style="min-width:180px;font-size:12px">
    <div style="font-weight:600;color:var(--color-ink);margin-bottom:4px">${escapeHtml(title)}</div>${body}${foot}
  </div>`;
}

/** "▲ 1.23%" / "▼ 0.45%" for a percentage change, or an empty string. */
export function signedPct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '';
  if (v === 0) return '0.00%';
  return `${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(2)}%`;
}

export function toneOfChange(v: number | null): 'up' | 'down' | 'muted' {
  if (v === null || v === 0) return 'muted';
  return v > 0 ? 'up' : 'down';
}
