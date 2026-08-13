/** 全链路监控模块指标（告警 / 健康度） */
import type { AlertHealthFact, MockData } from "../types";
import { monthOf, weekStartOf } from "../utils/date";
import { inPeriod, matchOrg, makeSeries, bucketOf, type MetricFilter } from "./common";

export function alertRowsOf(data: MockData, f: MetricFilter): AlertHealthFact[] {
  return data.alertHealth.filter((r) => inPeriod(r.date, f) && matchOrg(r, f));
}

export function alertKpis(data: MockData, f: MetricFilter) {
  const rows = alertRowsOf(data, f);
  const critical = rows.reduce((a, r) => a + r.critical, 0);
  const major = rows.reduce((a, r) => a + r.major, 0);
  const minor = rows.reduce((a, r) => a + r.minor, 0);
  const health = rows.length ? rows.reduce((a, r) => a + r.healthScore, 0) / rows.length : null;
  return { critical, major, minor, total: critical + major + minor, avgHealth: health };
}

export function alertsBySystem(data: MockData, f: MetricFilter, top = 10) {
  const nameOf = new Map(data.systems.map((s) => [s.systemId, s.systemName]));
  const agg = new Map<string, { critical: number; major: number; minor: number; health: number; days: number }>();
  for (const r of alertRowsOf(data, f)) {
    const g = agg.get(r.systemId) ?? { critical: 0, major: 0, minor: 0, health: 0, days: 0 };
    g.critical += r.critical;
    g.major += r.major;
    g.minor += r.minor;
    g.health += r.healthScore;
    g.days += 1;
    agg.set(r.systemId, g);
  }
  return [...agg.entries()]
    .map(([systemId, g]) => ({
      systemId,
      name: nameOf.get(systemId) ?? systemId,
      critical: g.critical,
      major: g.major,
      minor: g.minor,
      total: g.critical + g.major + g.minor,
      avgHealth: g.days ? Math.round((g.health / g.days) * 10) / 10 : null,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, top);
}

export function alertTrend(data: MockData, f: MetricFilter) {
  const rows = alertRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const critical = labels.map(() => 0);
  const major = labels.map(() => 0);
  const minor = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    critical[i] += r.critical;
    major[i] += r.major;
    minor[i] += r.minor;
  }
  return { labels, critical, major, minor };
}

/** 健康度矩阵：系统 × 周/月 平均分 */
export function healthMatrix(data: MockData, f: MetricFilter, by: "week" | "month" = "month", systemIds?: string[]) {
  const rows = alertRowsOf(data, f);
  const bucketFn = by === "week" ? weekStartOf : monthOf;
  const buckets = [...new Set(rows.map((r) => bucketFn(r.date)))].sort();
  const systems = data.systems.filter(
    (s) =>
      (!f.officeId || s.officeId === f.officeId) &&
      (!f.systemId || s.systemId === f.systemId) &&
      (!systemIds || systemIds.includes(s.systemId)),
  );
  const agg = new Map<string, { sum: number; cnt: number }>();
  for (const r of rows) {
    const key = `${r.systemId}|${bucketFn(r.date)}`;
    const g = agg.get(key) ?? { sum: 0, cnt: 0 };
    g.sum += r.healthScore;
    g.cnt += 1;
    agg.set(key, g);
  }
  return {
    buckets,
    systems: systems.map((s) => s.systemName),
    systemIds: systems.map((s) => s.systemId),
    cells: systems.flatMap((s, si) =>
      buckets.map((b, bi) => {
        const g = agg.get(`${s.systemId}|${b}`);
        return [bi, si, g ? Math.round(g.sum / g.cnt) : null] as [number, number, number | null];
      }),
    ),
  };
}

export function healthTrend(data: MockData, f: MetricFilter) {
  const rows = alertRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const sum = labels.map(() => 0);
  const cnt = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    sum[i] += r.healthScore;
    cnt[i] += 1;
  }
  return { labels, values: labels.map((_, i) => (cnt[i] ? Math.round((sum[i] / cnt[i]) * 10) / 10 : null)) };
}
