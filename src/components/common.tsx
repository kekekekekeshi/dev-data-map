/** 页面通用小组件 */
import type { ReactNode } from "react";
import { Tag } from "antd";

export function SectionTitle({ id, title, desc, extra }: { id?: string; title: string; desc?: string; extra?: ReactNode }) {
  return (
    <div className="section-title" id={id}>
      <div>
        <span className="section-title-text">{title}</span>
        {desc && <span className="section-title-desc">{desc}</span>}
      </div>
      {extra}
    </div>
  );
}

export function RiskTag({ level }: { level: "高" | "中" | "低" | "正常" | "超期" | "临期" }) {
  const color = level === "高" || level === "超期" ? "error" : level === "中" || level === "临期" ? "warning" : level === "正常" ? "success" : "default";
  return <Tag color={color}>{level}</Tag>;
}

export function GateTag({ passed }: { passed: boolean }) {
  return <Tag color={passed ? "success" : "error"}>{passed ? "通过" : "失败"}</Tag>;
}

export function SeverityTag({ severity }: { severity: string }) {
  const color = severity === "阻断" ? "error" : severity === "严重" ? "volcano" : severity === "一般" || severity === "主要" ? "warning" : "default";
  return <Tag color={color}>{severity}</Tag>;
}

/** KPI 卡片行容器 */
export function KpiRow({ children, cols }: { children: ReactNode; cols?: number }) {
  return (
    <div className="kpi-row" style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
      {children}
    </div>
  );
}

/** 两列图表栅格 */
export function ChartGrid({ children, cols = 2 }: { children: ReactNode; cols?: number }) {
  return (
    <div className="chart-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {children}
    </div>
  );
}
