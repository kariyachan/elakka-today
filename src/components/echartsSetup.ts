// Registers only the ECharts parts the app uses. Imported dynamically by EChart.tsx,
// so the charting library (~180 KB gzipped) loads after the figures are on screen.
import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, MarkPointComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, MarkPointComponent, MarkLineComponent, CanvasRenderer]);

export const init = echarts.init;
export type ECharts = echarts.ECharts;
