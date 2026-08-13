/** ECharts React 封装：主题上下文、自适应尺寸、事件绑定 */
import { createContext, useContext, useEffect, useRef } from "react";
import type { ECharts } from "echarts/core";
import echarts from "./echarts";

export type DashTheme = "light" | "dark";

/** 页面级主题（决策层大屏为 dark） */
export const DashThemeContext = createContext<DashTheme>("light");

export type EventHandlers = Record<string, (params: unknown) => void>;

interface EChartProps {
  option: Record<string, unknown>;
  height?: number;
  onEvents?: EventHandlers;
}

export function EChart({ option, height = 280, onEvents }: EChartProps) {
  const theme = useContext(DashThemeContext);
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ECharts | null>(null);
  const handlersRef = useRef<EventHandlers | undefined>(onEvents);
  handlersRef.current = onEvents;

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, theme === "dark" ? "dash-dark" : "dash-light");
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(ref.current);
    // 事件用稳定代理绑定，处理函数从 ref 取最新值
    const proxy = (eventName: string) => (params: unknown) => handlersRef.current?.[eventName]?.(params);
    const bound: Array<[string, (p: unknown) => void]> = [];
    for (const name of ["click", "dblclick"]) {
      const h = proxy(name);
      chart.on(name, h);
      bound.push([name, h]);
    }
    return () => {
      for (const [name, h] of bound) chart.off(name, h);
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [theme]);

  useEffect(() => {
    chartRef.current?.setOption(option as never, { notMerge: true });
  }, [option, theme]);

  return <div ref={ref} style={{ height, width: "100%" }} />;
}
