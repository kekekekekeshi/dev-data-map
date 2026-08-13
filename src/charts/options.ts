/** ECharts option 构造器：页面代码保持声明式 */

export const C = {
  info: "#2f6bff",
  good: "#22a06b",
  warn: "#f5a623",
  bad: "#e5484d",
  purple: "#7857ff",
  cyan: "#0bb8c2",
  neutral: "#8d99ae",
  pink: "#d67ab1",
};

export interface SeriesDef {
  name: string;
  data: Array<number | null>;
  type?: "bar" | "line";
  color?: string;
  stack?: string;
  yAxisIndex?: number;
  area?: boolean;
  smooth?: boolean;
  showValues?: boolean;
}

export interface AxisChartOpts {
  categories: string[];
  series: SeriesDef[];
  horizontal?: boolean;
  /** 全部序列堆叠 */
  stacked?: boolean;
  yName?: string;
  y2Name?: string;
  yMax?: number;
  yFmt?: (v: number) => string;
  legend?: boolean;
  markLine?: { value: number; label?: string; color?: string };
  rotateLabels?: number;
  gridLeft?: number;
  gridBottom?: number;
  dataZoom?: boolean;
  tooltipSuffix?: string;
}

export function axisChart(o: AxisChartOpts): Record<string, unknown> {
  const catAxis = {
    type: "category",
    data: o.categories,
    axisLabel: { rotate: o.rotateLabels ?? 0, hideOverlap: true },
  };
  const valAxis = (name?: string) => ({
    type: "value",
    name,
    max: o.yMax,
    axisLabel: o.yFmt ? { formatter: o.yFmt } : undefined,
  });
  const yAxes = o.y2Name !== undefined ? [valAxis(o.yName), valAxis(o.y2Name)] : valAxis(o.yName);
  const series = o.series.map((s, i) => ({
    name: s.name,
    type: s.type ?? "bar",
    data: s.data,
    stack: s.stack ?? (o.stacked ? "total" : undefined),
    yAxisIndex: s.yAxisIndex ?? 0,
    smooth: s.smooth ?? (s.type === "line"),
    itemStyle: s.color ? { color: s.color } : undefined,
    lineStyle: s.color ? { color: s.color } : undefined,
    areaStyle: s.area ? { opacity: 0.12 } : undefined,
    barMaxWidth: 26,
    connectNulls: true,
    label: s.showValues ? { show: true, position: o.horizontal ? "right" : "top", fontSize: 11 } : undefined,
    markLine:
      i === 0 && o.markLine
        ? {
            symbol: "none",
            silent: true,
            lineStyle: { color: o.markLine.color ?? C.warn, type: "dashed" },
            label: { formatter: o.markLine.label ?? `${o.markLine.value}`, position: "insideEndTop" },
            data: [o.horizontal ? { xAxis: o.markLine.value } : { yAxis: o.markLine.value }],
          }
        : undefined,
  }));
  return {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      valueFormatter: o.tooltipSuffix ? (v: number | null) => (v === null || v === undefined ? "—" : `${v}${o.tooltipSuffix}`) : undefined,
    },
    legend: o.legend === false || o.series.length < 2 ? undefined : { top: 0, type: "scroll" },
    grid: {
      left: o.gridLeft ?? 8,
      right: 16,
      top: o.series.length > 1 ? 30 : 16,
      bottom: (o.gridBottom ?? 0) + (o.dataZoom ? 40 : 6),
      containLabel: true,
    },
    xAxis: o.horizontal ? yAxes : catAxis,
    yAxis: o.horizontal ? { ...catAxis, inverse: true } : yAxes,
    dataZoom: o.dataZoom ? [{ type: "slider", height: 18, bottom: 6 }] : undefined,
    series,
  };
}

export interface PieOpts {
  data: Array<{ name: string; value: number; color?: string }>;
  donut?: boolean;
  radius?: [string, string] | string;
  center?: [string, string];
  label?: boolean;
  title?: string;
}

export function pieChart(o: PieOpts): Record<string, unknown> {
  return {
    tooltip: { trigger: "item", formatter: "{b}: {c}（{d}%）" },
    legend: { bottom: 0, type: "scroll" },
    title: o.title ? { text: o.title, left: "center", top: "42%", textStyle: { fontSize: 13, fontWeight: 500 } } : undefined,
    series: [
      {
        type: "pie",
        radius: o.radius ?? (o.donut ? ["46%", "70%"] : "68%"),
        center: o.center ?? ["50%", "46%"],
        data: o.data.map((d) => ({ ...d, itemStyle: d.color ? { color: d.color } : undefined })),
        label: o.label === false ? { show: false } : { formatter: "{b}\n{d}%" },
        emphasis: { scale: true },
      },
    ],
  };
}

export function gaugeChart(o: { value: number | null; name: string; target?: number; max?: number; unit?: string; good?: "higher" | "lower" }): Record<string, unknown> {
  const v = o.value ?? 0;
  const max = o.max ?? 100;
  const goodDir = o.good ?? "higher";
  const ok = o.target === undefined ? true : goodDir === "higher" ? v >= o.target : v <= o.target;
  const color = ok ? C.good : v >= (o.target ?? 0) * 0.93 && goodDir === "higher" ? C.warn : goodDir === "lower" && v <= (o.target ?? max) * 1.15 ? C.warn : C.bad;
  return {
    series: [
      {
        type: "gauge",
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max,
        radius: "95%",
        center: ["50%", "60%"],
        progress: { show: true, width: 12, itemStyle: { color } },
        axisLine: { lineStyle: { width: 12 } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { offsetCenter: [0, "28%"], fontSize: 13 },
        detail: {
          valueAnimation: false,
          offsetCenter: [0, "-8%"],
          fontSize: 26,
          formatter: o.value === null ? "—" : `${Math.round(v * 10) / 10}${o.unit ?? "%"}`,
          color: "inherit",
        },
        data: [{ value: v, name: o.name, itemStyle: { color } }],
      },
    ],
  };
}

export function funnelChart(o: { data: Array<{ name: string; value: number }> }): Record<string, unknown> {
  return {
    tooltip: { trigger: "item", formatter: "{b}: {c}" },
    series: [
      {
        type: "funnel",
        left: "8%",
        width: "84%",
        top: 8,
        bottom: 8,
        sort: "none",
        gap: 2,
        minSize: "12%",
        label: { show: true, position: "inside", formatter: "{b} {c}" },
        data: o.data,
      },
    ],
  };
}

export function heatmap(o: {
  xLabels: string[];
  yLabels: string[];
  cells: Array<[number, number, number | null]>;
  min: number;
  max: number;
  colors?: string[];
  unit?: string;
}): Record<string, unknown> {
  return {
    tooltip: {
      position: "top",
      formatter: (p: { value: [number, number, number | null] }) =>
        `${o.yLabels[p.value[1]]} · ${o.xLabels[p.value[0]]}：${p.value[2] ?? "—"}${o.unit ?? ""}`,
    },
    grid: { left: 8, right: 16, top: 8, bottom: 44, containLabel: true },
    xAxis: { type: "category", data: o.xLabels, splitArea: { show: true }, axisLabel: { hideOverlap: true } },
    yAxis: { type: "category", data: o.yLabels, splitArea: { show: true } },
    visualMap: {
      min: o.min,
      max: o.max,
      calculable: false,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      itemHeight: 220,
      inRange: { color: o.colors ?? [C.bad, C.warn, C.good] },
      textStyle: { fontSize: 11 },
    },
    series: [
      {
        type: "heatmap",
        data: o.cells.filter((c) => c[2] !== null),
        label: { show: o.xLabels.length * o.yLabels.length <= 260, fontSize: 10 },
        emphasis: { itemStyle: { shadowBlur: 6, shadowColor: "rgba(0,0,0,0.3)" } },
      },
    ],
  };
}

/** 日历热力图（个人 Commit） */
export function calendarHeatmap(o: { range: [string, string]; data: Array<[string, number]>; max: number }): Record<string, unknown> {
  return {
    tooltip: { formatter: (p: { value: [string, number] }) => `${p.value[0]}：${p.value[1]} 次提交` },
    visualMap: {
      min: 0,
      max: o.max,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      inRange: { color: ["#e6f0ff", "#2f6bff"] },
      textStyle: { fontSize: 11 },
    },
    calendar: {
      range: o.range,
      cellSize: ["auto", 14],
      top: 24,
      left: 40,
      right: 8,
      splitLine: { lineStyle: { color: "#d4dae3" } },
      itemStyle: { borderWidth: 2, borderColor: "#fff" },
      dayLabel: { nameMap: "ZH", fontSize: 10 },
      monthLabel: { nameMap: "ZH", fontSize: 10 },
      yearLabel: { show: false },
    },
    series: [{ type: "heatmap", coordinateSystem: "calendar", data: o.data }],
  };
}
