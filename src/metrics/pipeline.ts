/** 流水线模块指标（CI/CD 效能） */
import type { MockData, PipelineEnv, PipelineRunFact } from "../types";
import { safeRate } from "../utils/format";
import { avg, inPeriod, matchOrg, makeSeries, bucketOf, rateSeries, type MetricFilter } from "./common";

export const ENVS: PipelineEnv[] = ["测试", "预发", "生产"];

export function runsOf(data: MockData, f: MetricFilter, env?: PipelineEnv): PipelineRunFact[] {
  return data.pipelineRuns.filter((r) => inPeriod(r.date, f) && matchOrg(r, f) && (!env || r.env === env));
}

export interface PipelineKpis {
  runs: number;
  successRate: number | null;
  /** 全局构建平均耗时（成功） */
  avgBuildMin: number | null;
  rollbackRate: number | null;
  rollbacks: number;
  prodReleases: number;
  failFixHours: number | null;
  pipelineTotal: number;
}

export function pipelineKpis(data: MockData, f: MetricFilter): PipelineKpis {
  const rows = runsOf(data, f);
  const success = rows.filter((r) => r.success);
  const prod = rows.filter((r) => r.env === "生产" && r.success);
  const rollbacks = prod.filter((r) => r.isRollback).length;
  const fixes = rows.filter((r) => !r.success && r.fixHours !== undefined).map((r) => r.fixHours!);
  const pipelineIds = new Set(data.pipelines.filter((p) => matchOrg(p, f)).map((p) => p.pipelineId));
  return {
    runs: rows.length,
    successRate: safeRate(success.length, rows.length),
    avgBuildMin: avg(success.map((r) => r.durationMin)),
    rollbackRate: safeRate(rollbacks, prod.length),
    rollbacks,
    prodReleases: prod.length,
    failFixHours: avg(fixes),
    pipelineTotal: pipelineIds.size,
  };
}

/** 分环境统计 */
export function envStats(data: MockData, f: MetricFilter) {
  return ENVS.map((env) => {
    const rows = runsOf(data, f, env);
    const success = rows.filter((r) => r.success);
    return {
      env,
      runs: rows.length,
      success: success.length,
      successRate: safeRate(success.length, rows.length),
      avgMin: avg(success.map((r) => r.durationMin)),
    };
  });
}

/** 分环境构建时长趋势（成功） */
export function buildTrend(data: MockData, f: MetricFilter) {
  const { labels, index } = makeSeries(f);
  const series = ENVS.map((env) => {
    const sum = labels.map(() => 0);
    const cnt = labels.map(() => 0);
    for (const r of runsOf(data, f, env)) {
      if (!r.success) continue;
      const i = index.get(bucketOf(r.date, f));
      if (i === undefined) continue;
      sum[i] += r.durationMin;
      cnt[i] += 1;
    }
    return { name: env, data: labels.map((_, i) => (cnt[i] ? Math.round((sum[i] / cnt[i]) * 10) / 10 : null)) };
  });
  return { labels, series };
}

export function successTrend(data: MockData, f: MetricFilter, env?: PipelineEnv) {
  return rateSeries(runsOf(data, f, env), f, (r) => r.date, (r) => (r.success ? 1 : 0), () => 1);
}

/** 生产回滚率月度趋势 */
export function rollbackTrend(data: MockData, f: MetricFilter) {
  const prod = runsOf(data, f, "生产").filter((r) => r.success);
  return rateSeries(prod, { ...f, granularity: "month" }, (r) => r.date, (r) => (r.isRollback ? 1 : 0), () => 1);
}

export function rollbackList(data: MockData, f: MetricFilter) {
  return runsOf(data, f, "生产").filter((r) => r.isRollback);
}

export function failedRuns(data: MockData, f: MetricFilter) {
  return runsOf(data, f).filter((r) => !r.success);
}

/** 失败修复时长趋势 */
export function fixHoursTrend(data: MockData, f: MetricFilter) {
  const rows = runsOf(data, f).filter((r) => !r.success && r.fixHours !== undefined);
  const { labels, index } = makeSeries(f);
  const sum = labels.map(() => 0);
  const cnt = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    sum[i] += r.fixHours!;
    cnt[i] += 1;
  }
  return { labels, values: labels.map((_, i) => (cnt[i] ? Math.round((sum[i] / cnt[i]) * 10) / 10 : null)) };
}

/** 流水线存量（环境 × 类别） */
export function pipelineInventory(data: MockData, f: MetricFilter) {
  const rows = data.pipelines.filter((p) => matchOrg(p, f));
  const categories = ["构建", "部署", "质量检查"] as const;
  return {
    envs: ENVS,
    series: categories.map((c) => ({
      name: c,
      data: ENVS.map((e) => rows.filter((p) => p.env === e && p.category === c).length),
    })),
    total: rows.length,
  };
}

export function runTrend(data: MockData, f: MetricFilter) {
  const rows = runsOf(data, f);
  const { labels, index } = makeSeries(f);
  const values = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i !== undefined) values[i] += 1;
  }
  return { labels, values };
}
