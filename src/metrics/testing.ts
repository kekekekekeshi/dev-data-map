/** 测试模块指标（测试平台） */
import type { DefectSeverity, DefectStatus, MockData } from "../types";
import { ANCHOR, monthOf } from "../utils/date";
import { safeRate } from "../utils/format";
import { avg, inPeriod, matchOrg, makeSeries, bucketOf, rateSeries, type MetricFilter } from "./common";

export function defectsOf(data: MockData, f: MetricFilter) {
  return data.defects.filter((d) => inPeriod(d.createdAt, f) && matchOrg(d, f));
}

export function casesOf(data: MockData, f: MetricFilter) {
  return data.testCases.filter((c) => matchOrg(c, f));
}

export function testRunsOf(data: MockData, f: MetricFilter) {
  return data.testRuns.filter((r) => inPeriod(r.date, f) && matchOrg(r, f));
}

export interface TestKpis {
  totalCases: number;
  newCasesThisMonth: number;
  totalDefects: number;
  resolvedDefects: number;
  resolveRate: number | null;
  passRate: number | null;
  failRate: number | null;
  avgRoundMin: number | null;
}

export function testKpis(data: MockData, f: MetricFilter): TestKpis {
  const cases = casesOf(data, f).filter((c) => c.createdAt <= f.end);
  const thisMonth = monthOf(ANCHOR);
  const newThisMonth = cases.filter((c) => monthOf(c.createdAt) === thisMonth).length;
  const defects = defectsOf(data, f);
  const resolved = defects.filter((d) => d.status === "已解决" || d.status === "已关闭").length;
  const runs = testRunsOf(data, f);
  const executed = runs.reduce((a, r) => a + r.executed, 0);
  const passed = runs.reduce((a, r) => a + r.passed, 0);
  const failed = runs.reduce((a, r) => a + r.failed, 0);
  return {
    totalCases: cases.length,
    newCasesThisMonth: newThisMonth,
    totalDefects: defects.length,
    resolvedDefects: resolved,
    resolveRate: safeRate(resolved, defects.length),
    passRate: safeRate(passed, executed),
    failRate: safeRate(failed, executed),
    avgRoundMin: avg(runs.map((r) => r.durationMin)),
  };
}

/** 用例新增月度趋势 */
export function caseTrend(data: MockData, f: MetricFilter) {
  const rows = casesOf(data, f).filter((c) => inPeriod(c.createdAt, f));
  const { labels, index } = makeSeries({ ...f, granularity: "month" });
  const values = labels.map(() => 0);
  for (const c of rows) {
    const i = index.get(monthOf(c.createdAt));
    if (i !== undefined) values[i] += 1;
  }
  return { labels, values };
}

/** 月度用例创建与优先级分布 */
export function casePriorityTrend(data: MockData, f: MetricFilter) {
  const rows = casesOf(data, f).filter((c) => inPeriod(c.createdAt, f));
  const { labels, index } = makeSeries({ ...f, granularity: "month" });
  const priorities = ["P0", "P1", "P2", "P3"] as const;
  const series = priorities.map((p) => ({
    name: p,
    data: labels.map(() => 0),
  }));
  for (const c of rows) {
    const i = index.get(monthOf(c.createdAt));
    if (i === undefined) continue;
    series[priorities.indexOf(c.priority)].data[i] += 1;
  }
  return { labels, series };
}

export const DEFECT_STATUSES: DefectStatus[] = ["新建", "处理中", "已解决", "已关闭", "重新打开"];
export const DEFECT_SEVERITIES: DefectSeverity[] = ["阻断", "严重", "一般", "轻微"];

/** 缺陷状态 × 严重度矩阵 */
export function defectStatusSeverity(data: MockData, f: MetricFilter) {
  const rows = defectsOf(data, f);
  return {
    severities: DEFECT_SEVERITIES,
    series: DEFECT_STATUSES.map((st) => ({
      name: st,
      data: DEFECT_SEVERITIES.map((sev) => rows.filter((d) => d.status === st && d.severity === sev).length),
    })),
    byStatus: DEFECT_STATUSES.map((st) => ({ name: st, value: rows.filter((d) => d.status === st).length })),
    bySeverity: DEFECT_SEVERITIES.map((sev) => ({ name: sev, value: rows.filter((d) => d.severity === sev).length })),
  };
}

export function officeDefectDist(data: MockData, f: MetricFilter) {
  return data.offices
    .map((o) => ({
      officeId: o.officeId,
      name: o.officeName,
      count: defectsOf(data, { ...f, officeId: o.officeId, systemId: undefined }).length,
    }))
    .sort((a, b) => b.count - a.count);
}

export function systemDefectTop(data: MockData, f: MetricFilter, top = 10) {
  const nameOf = new Map(data.systems.map((s) => [s.systemId, s.systemName]));
  const byId = new Map<string, number>();
  for (const d of defectsOf(data, f)) byId.set(d.systemId, (byId.get(d.systemId) ?? 0) + 1);
  return [...byId.entries()]
    .map(([systemId, count]) => ({ systemId, name: nameOf.get(systemId) ?? systemId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, top);
}

/** 缺陷燃尽：新增 vs 解决 */
export function defectBurndown(data: MockData, f: MetricFilter) {
  const rows = data.defects.filter((d) => matchOrg(d, f));
  const { labels, index } = makeSeries(f);
  const created = labels.map(() => 0);
  const resolved = labels.map(() => 0);
  for (const d of rows) {
    const ci = index.get(bucketOf(d.createdAt, f));
    if (ci !== undefined && inPeriod(d.createdAt, f)) created[ci] += 1;
    if (d.resolvedAt && inPeriod(d.resolvedAt, f)) {
      const ri = index.get(bucketOf(d.resolvedAt, f));
      if (ri !== undefined) resolved[ri] += 1;
    }
  }
  return { labels, created, resolved };
}

/** 用例通过率趋势 + 单轮时长趋势 */
export function testRunTrend(data: MockData, f: MetricFilter) {
  const rows = testRunsOf(data, f);
  const pass = rateSeries(rows, f, (r) => r.date, (r) => r.passed, (r) => r.executed);
  const { labels, index } = makeSeries(f);
  const dSum = labels.map(() => 0);
  const dCnt = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    dSum[i] += r.durationMin;
    dCnt[i] += 1;
  }
  return {
    labels: pass.labels,
    passRate: pass.values,
    duration: labels.map((_, i) => (dCnt[i] ? Math.round(dSum[i] / dCnt[i]) : null)),
  };
}
