/**
 * 指标层通用助手：组织/时间过滤、分桶、加权率。
 * 率类指标一律"分子和 ÷ 分母和"，禁止平均的平均。
 */
import type { Granularity } from "../types";
import { bucketKey, bucketLabels } from "../utils/date";

export interface MetricFilter {
  start: string;
  end: string;
  granularity?: Granularity;
  officeId?: string;
  systemId?: string;
  personId?: string;
  projectId?: string;
  demandDept?: string;
}

export interface OrgRow {
  officeId?: string;
  systemId?: string;
  personId?: string;
}

export function matchOrg(row: OrgRow, f: MetricFilter): boolean {
  if (f.officeId && row.officeId !== f.officeId) return false;
  if (f.systemId && row.systemId !== f.systemId) return false;
  if (f.personId && row.personId !== f.personId) return false;
  return true;
}

export function inPeriod(date: string, f: MetricFilter): boolean {
  return date >= f.start && date <= f.end;
}

export function granOf(f: MetricFilter): Granularity {
  return f.granularity ?? "month";
}

/** 时间序列骨架：labels + 按桶累加器 */
export function makeSeries(f: MetricFilter): { labels: string[]; index: Map<string, number> } {
  const labels = bucketLabels(f.start, f.end, granOf(f));
  return { labels, index: new Map(labels.map((l, i) => [l, i])) };
}

export function bucketOf(date: string, f: MetricFilter): string {
  return bucketKey(date, granOf(f));
}

/** 通用求和序列 */
export function sumSeries<T>(
  rows: T[],
  f: MetricFilter,
  dateOf: (r: T) => string,
  valueOf: (r: T) => number,
): { labels: string[]; values: number[] } {
  const { labels, index } = makeSeries(f);
  const values = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(dateOf(r), f));
    if (i !== undefined) values[i] += valueOf(r);
  }
  return { labels, values };
}

/** 加权率序列：分子和 ÷ 分母和（×100） */
export function rateSeries<T>(
  rows: T[],
  f: MetricFilter,
  dateOf: (r: T) => string,
  numOf: (r: T) => number,
  denOf: (r: T) => number,
): { labels: string[]; values: (number | null)[] } {
  const { labels, index } = makeSeries(f);
  const num = labels.map(() => 0);
  const den = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(dateOf(r), f));
    if (i === undefined) continue;
    num[i] += numOf(r);
    den[i] += denOf(r);
  }
  return { labels, values: labels.map((_, i) => (den[i] ? (num[i] / den[i]) * 100 : null)) };
}

export function sumBy<T, K>(rows: T[], keyOf: (r: T) => K, valueOf: (r: T) => number): Map<K, number> {
  const m = new Map<K, number>();
  for (const r of rows) {
    const k = keyOf(r);
    m.set(k, (m.get(k) ?? 0) + valueOf(r));
  }
  return m;
}

export function groupBy<T, K>(rows: T[], keyOf: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const k = keyOf(r);
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  }
  return m;
}

export function avg(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** 月份标签美化：2025-08 → 25-08 */
export function shortMonth(label: string): string {
  return label.length === 7 ? label.slice(2) : label.length === 10 ? label.slice(5) : label;
}
