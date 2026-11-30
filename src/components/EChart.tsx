import { useEffect, useRef, useState } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { ECharts } from './echartsSetup';
import { cssVar } from '../theme';
import { ChartSkeleton } from './Skeleton';

// Chart colours come from the CSS theme tokens, read when a chart is built. The app
// remounts on a theme switch, so charts are rebuilt with the new palette.
const token = {
  get accent() {
    return cssVar('--color-accent', '#3a7bd5');
  },
  get ink() {
    return cssVar('--color-ink', '#2b2f36');
  },
  get body() {
    return cssVar('--color-body', '#444b55');
  },
  get muted() {
    return cssVar('--color-muted', '#8a919c');
  },
  get line() {
    return cssVar('--color-line', '#ececec');
  },
  get surface() {
    return cssVar('--color-surface', '#ffffff');
  },
};

export const CHART_COLORS = {
  get avg() {
    return token.accent;
  },
  max: '#e8833a',
  get min() {
    return token.muted;
  },
  get volume() {
    return cssVar('--color-chart-volume', '#e9eef5');
  },
  get series() {
    return [token.accent, '#e8833a', '#2e9e5b', '#8e6bd1', '#d9534f', '#1f9aa8', '#b8860b', '#7d8896'];
  },
  get line() {
    return token.line;
  },
  get label() {
    return token.body;
  },
  get muted() {
    return token.muted;
  },
  get surface() {
    return token.surface;
  },
  get up() {
    return cssVar('--color-up', '#2e9e5b');
  },
  get down() {
    return cssVar('--color-down', '#d9534f');
  },
};

function baseOption() {
  return {
    textStyle: { fontFamily: "'Inter Variable', 'Noto Sans Malayalam Variable', system-ui, sans-serif", color: token.muted },
    tooltip: {
      backgroundColor: token.surface,
      borderColor: token.line,
      textStyle: { color: token.ink, fontSize: 12 },
      extraCssText: 'box-shadow:0 2px 8px rgba(0,0,0,.12);border-radius:3px;',
    },
    legend: { textStyle: { color: token.body, fontSize: 11 }, icon: 'roundRect', itemWidth: 12, itemHeight: 3 },
  };
}

/** Axis defaults for the flat style: no axis lines, hairline grid. */
export const AXIS = {
  get category() {
    return { axisLine: { lineStyle: { color: token.line } }, axisTick: { show: false }, axisLabel: { fontSize: 11, color: token.muted } };
  },
  get value() {
    return { splitLine: { lineStyle: { color: cssVar('--color-chart-grid', '#f1f2f4') } }, axisLabel: { fontSize: 11, color: token.muted } };
  },
};

// Shared across charts so the library is fetched once.
let loader: Promise<typeof import('./echartsSetup')> | null = null;
function loadEcharts() {
  loader ??= import('./echartsSetup');
  return loader;
}

interface Props {
  option: EChartsCoreOption;
  height?: number;
  /** Accessible summary of what the chart shows. */
  ariaLabel: string;
}

function apply(chart: ECharts, option: EChartsCoreOption) {
  chart.setOption(baseOption(), { notMerge: true });
  chart.setOption(option);
}

/** Chart that shows a skeleton until the charting library has loaded and drawn. */
export function EChart({ option, height = 340, ariaLabel }: Readonly<Props>) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts | null>(null);
  const latestOption = useRef(option);
  const [ready, setReady] = useState(false);
  latestOption.current = option;

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    loadEcharts()
      .then(({ init }) => {
        if (disposed || !el.current) return;
        const instance = init(el.current, undefined, { renderer: 'canvas' });
        chart.current = instance;
        apply(instance, latestOption.current);
        observer = new ResizeObserver(() => instance.resize());
        observer.observe(el.current);
        setReady(true);
      })
      .catch(() => {
        // Library failed to load (e.g. offline): keep the skeleton; figures and tables still work.
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (chart.current) apply(chart.current, option);
  }, [option]);

  return (
    <div className="relative w-full" style={{ height }}>
      <div ref={el} role="img" aria-label={ariaLabel} className="h-full w-full" />
      {!ready && <ChartSkeleton height={height} className="absolute inset-0" />}
    </div>
  );
}
