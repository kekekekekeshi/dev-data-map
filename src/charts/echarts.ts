/** ECharts 按需注册 + 双主题（浅色工作台 / 深色大屏） */
import * as echarts from "echarts/core";
import {
  BarChart,
  FunnelChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  PieChart,
  ScatterChart,
} from "echarts/charts";
import {
  CalendarComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  GaugeChart,
  FunnelChart,
  HeatmapChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  TitleComponent,
  MarkLineComponent,
  VisualMapComponent,
  CalendarComponent,
  DataZoomComponent,
  CanvasRenderer,
]);

export const PALETTE_LIGHT = ["#2f6bff", "#22a06b", "#f5a623", "#e5484d", "#7857ff", "#0bb8c2", "#d67ab1", "#8d99ae", "#5b8c00", "#b37feb"];
export const PALETTE_DARK = ["#4d8dff", "#3ddc97", "#ffc53d", "#ff7875", "#9b8afb", "#36cfc9", "#ff85c0", "#95a5bd", "#a0d911", "#d3adf7"];

echarts.registerTheme("dash-light", {
  color: PALETTE_LIGHT,
  textStyle: { color: "#3d485c" },
  legend: { textStyle: { color: "#5a6779" } },
  categoryAxis: {
    axisLine: { lineStyle: { color: "#d4dae3" } },
    axisLabel: { color: "#6b7686" },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisLabel: { color: "#6b7686" },
    splitLine: { lineStyle: { color: "#eef1f5" } },
  },
  tooltip: { backgroundColor: "#ffffff", borderColor: "#e3e8ef", textStyle: { color: "#2b3648" } },
});

echarts.registerTheme("dash-dark", {
  color: PALETTE_DARK,
  backgroundColor: "transparent",
  textStyle: { color: "#c4cfe1" },
  legend: { textStyle: { color: "#9fb0c9" } },
  categoryAxis: {
    axisLine: { lineStyle: { color: "#28344d" } },
    axisLabel: { color: "#8ea0bd" },
    splitLine: { show: false },
  },
  valueAxis: {
    axisLine: { show: false },
    axisLabel: { color: "#8ea0bd" },
    splitLine: { lineStyle: { color: "#1c2740" } },
  },
  tooltip: { backgroundColor: "#131e33", borderColor: "#2b3a57", textStyle: { color: "#dbe4f1" } },
});

export default echarts;
