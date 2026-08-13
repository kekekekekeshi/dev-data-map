/** 数值格式化：分母为 0 的率一律显示 "—"，不出现 NaN/Infinity */

export function safeRate(num: number, den: number): number | null {
  if (!den) return null;
  return (num / den) * 100;
}

export function safeDiv(num: number, den: number): number | null {
  if (!den) return null;
  return num / den;
}

export function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return Math.round(n).toLocaleString("zh-CN");
}

export function fmtNum(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toFixed(digits);
}

/** x 为百分数（0~100） */
export function fmtPct(x: number | null | undefined, digits = 1): string {
  if (x === null || x === undefined || Number.isNaN(x)) return "—";
  return `${x.toFixed(digits)}%`;
}

export function fmtHours(h: number | null | undefined, digits = 1): string {
  if (h === null || h === undefined || Number.isNaN(h)) return "—";
  return `${h.toFixed(digits)}h`;
}

export function fmtDays(d: number | null | undefined, digits = 1): string {
  if (d === null || d === undefined || Number.isNaN(d)) return "—";
  return `${d.toFixed(digits)} 天`;
}

export function fmtMinutes(m: number | null | undefined): string {
  if (m === null || m === undefined || Number.isNaN(m)) return "—";
  if (m >= 60) return `${(m / 60).toFixed(1)}h`;
  return `${m.toFixed(0)}min`;
}

/** 环比变化（百分点或百分比），返回 { text, delta } */
export function deltaOf(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null) return null;
  return cur - prev;
}

/** 环比相对变化率（%），用于计数类 */
export function deltaRateOf(cur: number | null, prev: number | null): number | null {
  if (cur === null || prev === null || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
