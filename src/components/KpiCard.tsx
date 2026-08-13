/** KPI 卡：大数字 + 环比箭头 + 目标红黄绿灯 */
import { KPI_SPECS, statusOf, type KpiStatus } from "../metrics/kpi";

interface KpiCardProps {
  label: string;
  value: string;
  /** KPI 注册表 id：用于红黄绿判定与目标显示 */
  specId?: string;
  rawValue?: number | null;
  /** 环比变化：pp（百分点）/ pct（相对%）/ abs（绝对值） */
  delta?: number | null;
  deltaKind?: "pp" | "pct" | "abs";
  /** 上升是否为好（默认取 spec 方向） */
  upIsGood?: boolean;
  sub?: string;
  onClick?: () => void;
}

const STATUS_COLORS: Record<KpiStatus, string> = { good: "#22a06b", warn: "#f5a623", bad: "#e5484d" };

export function KpiCard({ label, value, specId, rawValue, delta, deltaKind = "pp", upIsGood, sub, onClick }: KpiCardProps) {
  const spec = specId ? KPI_SPECS[specId] : undefined;
  const status = specId ? statusOf(specId, rawValue) : undefined;
  const goodWhenUp = upIsGood ?? (spec ? spec.direction === "higher" : true);

  let deltaNode: JSX.Element | null = null;
  if (delta !== null && delta !== undefined) {
    const up = delta > 0;
    const good = delta === 0 ? undefined : up === goodWhenUp;
    const text =
      deltaKind === "pp" ? `${Math.abs(delta).toFixed(1)}pp` : deltaKind === "pct" ? `${Math.abs(delta).toFixed(1)}%` : `${Math.abs(Math.round(delta * 10) / 10)}`;
    deltaNode = (
      <span className={`kpi-delta ${good === undefined ? "" : good ? "kpi-delta-good" : "kpi-delta-bad"}`}>
        {delta === 0 ? "持平" : `${up ? "↑" : "↓"} ${text}`}
      </span>
    );
  }

  return (
    <div className={`kpi-card ${onClick ? "kpi-card-clickable" : ""}`} onClick={onClick} title={spec?.description}>
      <div className="kpi-label">
        {status && <span className="kpi-dot" style={{ background: STATUS_COLORS[status] }} />}
        {label}
      </div>
      <div className="kpi-value-row">
        <span className="kpi-value">{value}</span>
        {deltaNode}
      </div>
      <div className="kpi-sub">
        {sub ?? (spec?.target !== undefined ? `目标 ${spec.direction === "higher" ? "≥" : "≤"} ${spec.target}${spec.unit === "%" ? "%" : ""} · ${spec.source}` : spec?.source ?? "")}
      </div>
    </div>
  );
}
