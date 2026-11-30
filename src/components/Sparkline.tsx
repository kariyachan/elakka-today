import { useId } from 'react';

/**
 * Tiny inline SVG trend line (no chart library, so it draws instantly).
 * Colour comes from `currentColor`, so set it with a text colour class.
 */
export function Sparkline({ values, className = '', ariaLabel }: Readonly<{ values: Array<number | null>; className?: string; ariaLabel: string }>) {
  const gradientId = useId();
  const points = values.map((v, i) => ({ i, v })).filter((p): p is { i: number; v: number } => p.v !== null);
  if (points.length < 2) return null;

  const W = 100;
  const H = 32;
  const min = Math.min(...points.map((p) => p.v));
  const max = Math.max(...points.map((p) => p.v));
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * W;
  const y = (v: number) => H - 2 - ((v - min) / span) * (H - 4);
  const line = points.map((p) => `${x(p.i).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ');
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const area = `M${x(first.i)},${H} L${line.replaceAll(' ', ' L')} L${x(last.i)},${H} Z`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className} role="img" aria-label={ariaLabel}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(last.i)} cy={y(last.v)} r="2.2" fill="currentColor" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
