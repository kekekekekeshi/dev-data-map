/** 图表卡片：标题 + 副标题（口径）+ 图表 + 下钻提示 */
import type { ReactNode } from "react";
import { EChart, type EventHandlers } from "../charts/EChart";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  height?: number;
  option?: Record<string, unknown>;
  onEvents?: EventHandlers;
  extra?: ReactNode;
  children?: ReactNode;
  drillHint?: string;
  empty?: boolean;
}

export function ChartCard({ title, subtitle, height = 280, option, onEvents, extra, children, drillHint, empty }: ChartCardProps) {
  return (
    <div className="chart-card">
      <div className="chart-card-head">
        <div>
          <div className="chart-card-title">{title}</div>
          {subtitle && <div className="chart-card-subtitle">{subtitle}</div>}
        </div>
        {extra && <div className="chart-card-extra">{extra}</div>}
      </div>
      {empty ? (
        <div className="chart-empty" style={{ height }}>
          当前筛选无数据
        </div>
      ) : option ? (
        <EChart option={option} height={height} onEvents={onEvents} />
      ) : (
        children
      )}
      {drillHint && !empty && <div className="chart-drill-hint">{drillHint}</div>}
    </div>
  );
}
