/** 代码库模块指标（数据来源：代码仓库、研发平台） */
import type { CommitDailyFact, MockData } from "../types";
import { diffDays } from "../utils/date";
import { safeRate, safeDiv } from "../utils/format";
import { inPeriod, matchOrg, makeSeries, bucketOf, rateSeries, type MetricFilter } from "./common";
import { reqsOf } from "./requirement";

export function commitRowsOf(data: MockData, f: MetricFilter): CommitDailyFact[] {
  return data.commitDaily.filter((r) => inPeriod(r.date, f) && matchOrg(r, f));
}

export function netOf(r: CommitDailyFact): number {
  return r.addBiz + r.addTest + r.addCfg - r.delBiz - r.delTest - r.delCfg;
}

export function grossOf(r: CommitDailyFact): number {
  return r.addBiz + r.addTest + r.addCfg + r.delBiz + r.delTest + r.delCfg;
}

export interface RepoKpis {
  activeDevs: number;
  commits: number;
  netLines: number;
  netBiz: number;
  netTest: number;
  netCfg: number;
  largeCommits: number;
  largeRate: number | null;
  /** 代码提交量：新增+删除绝对值 */
  grossLines: number;
  /** 日均提交次数 */
  freqDaily: number | null;
}

export function repoKpis(data: MockData, f: MetricFilter): RepoKpis {
  const rows = commitRowsOf(data, f);
  const activeIds = new Set<string>();
  const personById = new Map(data.persons.map((p) => [p.personId, p]));
  let commits = 0, large = 0, netBiz = 0, netTest = 0, netCfg = 0, gross = 0;
  for (const r of rows) {
    // 有效活跃开发人数：过滤离职账号
    if (personById.get(r.personId)?.active) activeIds.add(r.personId);
    commits += r.commits;
    large += r.largeCommits;
    netBiz += r.addBiz - r.delBiz;
    netTest += r.addTest - r.delTest;
    netCfg += r.addCfg - r.delCfg;
    gross += grossOf(r);
  }
  const days = Math.max(1, diffDays(f.start, f.end) + 1);
  return {
    activeDevs: activeIds.size,
    commits,
    netLines: netBiz + netTest + netCfg,
    netBiz,
    netTest,
    netCfg,
    largeCommits: large,
    largeRate: safeRate(large, commits),
    grossLines: gross,
    freqDaily: safeDiv(commits, days),
  };
}

export function commitTrend(data: MockData, f: MetricFilter) {
  const rows = commitRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const commits = labels.map(() => 0);
  const net = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    commits[i] += r.commits;
    net[i] += netOf(r);
  }
  return { labels, commits, net };
}

export function netComposition(data: MockData, f: MetricFilter) {
  const rows = commitRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const biz = labels.map(() => 0);
  const test = labels.map(() => 0);
  const cfg = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    biz[i] += r.addBiz - r.delBiz;
    test[i] += r.addTest - r.delTest;
    cfg[i] += r.addCfg - r.delCfg;
  }
  return { labels, biz, test, cfg };
}

export function largeRateTrend(data: MockData, f: MetricFilter) {
  return rateSeries(commitRowsOf(data, f), f, (r) => r.date, (r) => r.largeCommits, (r) => r.commits);
}

export function activeDevTrend(data: MockData, f: MetricFilter) {
  const rows = commitRowsOf(data, f);
  const activeById = new Map(data.persons.map((p) => [p.personId, p.active]));
  const { labels, index } = makeSeries(f);
  const sets = labels.map(() => new Set<string>());
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i !== undefined && activeById.get(r.personId)) sets[i].add(r.personId);
  }
  return { labels, values: sets.map((s) => s.size) };
}

/** 人员效能一览（处经理视图；受权限约束） */
export function personEfficiency(data: MockData, f: MetricFilter) {
  const rows = commitRowsOf(data, f);
  const agg = new Map<string, { commits: number; net: number; large: number; days: Set<string> }>();
  for (const r of rows) {
    const g = agg.get(r.personId) ?? { commits: 0, net: 0, large: 0, days: new Set() };
    g.commits += r.commits;
    g.net += netOf(r);
    g.large += r.largeCommits;
    g.days.add(r.date);
    agg.set(r.personId, g);
  }
  const personById = new Map(data.persons.map((p) => [p.personId, p]));
  return [...agg.entries()]
    .map(([personId, g]) => {
      const p = personById.get(personId);
      return {
        personId,
        name: p?.name ?? personId,
        role: p?.role ?? "开发",
        active: p?.active ?? true,
        commits: g.commits,
        netLines: g.net,
        largeCommits: g.large,
        largeRate: safeRate(g.large, g.commits),
        activeDays: g.days.size,
      };
    })
    .sort((a, b) => b.commits - a.commits);
}

/* ---------- 迭代代码交付达成率 ---------- */

export function iterationDelivery(data: MockData, f: MetricFilter) {
  const reqs = reqsOf(data, f);
  return data.iterations
    .filter((it) => it.endDate >= f.start && it.startDate <= f.end)
    .map((it) => {
      const planned = reqs.filter((r) => r.iterationId === it.iterationId);
      const onTime = planned.filter((r) => r.mergedAt && r.mergedAt <= it.endDate);
      return {
        iterationId: it.iterationId,
        name: it.name,
        range: `${it.startDate.slice(5)}~${it.endDate.slice(5)}`,
        endDate: it.endDate,
        planned: planned.length,
        onTime: onTime.length,
        rate: safeRate(onTime.length, planned.length),
      };
    })
    .filter((x) => x.planned > 0);
}

/** 未按时合入清单 */
export function iterationLateList(data: MockData, f: MetricFilter, iterationId?: string) {
  const reqs = reqsOf(data, f);
  const iters = new Map(data.iterations.map((i) => [i.iterationId, i]));
  return reqs
    .filter((r) => (iterationId ? r.iterationId === iterationId : true))
    .filter((r) => {
      const it = r.iterationId ? iters.get(r.iterationId) : undefined;
      if (!it || it.endDate < f.start || it.startDate > f.end) return false;
      return !(r.mergedAt && r.mergedAt <= it.endDate);
    });
}

/* ---------- 分支使用合规率 ---------- */

export function branchCompliance(data: MockData, f: MetricFilter) {
  const rows = data.mrs.filter((m) => inPeriod(m.mergedAt, f) && matchOrg(m, f));
  const compliant = rows.filter((m) => m.compliant).length;
  return { total: rows.length, compliant, rate: safeRate(compliant, rows.length) };
}

export function complianceBySystem(data: MockData, f: MetricFilter) {
  return data.systems
    .filter((s) => !f.officeId || s.officeId === f.officeId)
    .map((s) => ({ systemId: s.systemId, name: s.systemName, ...branchCompliance(data, { ...f, systemId: s.systemId }) }))
    .filter((x) => x.total > 0)
    .sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));
}

export function violationMrs(data: MockData, f: MetricFilter) {
  return data.mrs.filter((m) => inPeriod(m.mergedAt, f) && matchOrg(m, f) && !m.compliant);
}

/* ---------- 需求代码提交量 / 开发耗时 ---------- */

export function reqCommitVolume(data: MockData, f: MetricFilter, top = 15) {
  const rows = commitRowsOf(data, f).filter((r) => r.reqId);
  const byReq = new Map<string, number>();
  for (const r of rows) byReq.set(r.reqId!, (byReq.get(r.reqId!) ?? 0) + r.commits);
  const titleOf = new Map(data.requirements.map((r) => [r.reqId, r.title]));
  return [...byReq.entries()]
    .map(([reqId, commits]) => ({ reqId, title: titleOf.get(reqId) ?? reqId, commits }))
    .sort((a, b) => b.commits - a.commits)
    .slice(0, top);
}

export function avgDevEffort(data: MockData, f: MetricFilter) {
  const reqs = reqsOf(data, f).filter((r) => r.devEffortDays > 0 && r.stageDoneAt["开发"] && inPeriod(r.stageDoneAt["开发"]!, f));
  const avgDays = reqs.length ? reqs.reduce((a, r) => a + r.devEffortDays, 0) / reqs.length : null;
  // Commit 维度：需求有效开发小时 ÷ 需求 commit 数
  const commitsByReq = new Map<string, number>();
  for (const r of commitRowsOf(data, { ...f, start: "2025-01-01" })) {
    if (r.reqId) commitsByReq.set(r.reqId, (commitsByReq.get(r.reqId) ?? 0) + r.commits);
  }
  const perCommit = reqs
    .map((r) => {
      const c = commitsByReq.get(r.reqId) ?? 0;
      return c > 0 ? (r.devEffortDays * 8) / c : null;
    })
    .filter((x): x is number => x !== null);
  return {
    avgDays,
    perCommitHours: perCommit.length ? perCommit.reduce((a, b) => a + b, 0) / perCommit.length : null,
    count: reqs.length,
  };
}

export function devEffortByOffice(data: MockData, f: MetricFilter) {
  return data.offices.map((o) => ({
    officeId: o.officeId,
    name: o.officeName,
    ...avgDevEffort(data, { ...f, officeId: o.officeId }),
  }));
}
