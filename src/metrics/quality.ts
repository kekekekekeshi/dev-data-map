/** 代码质检模块指标（SonarQube 口径，int/npd 分支） */
import type { MockData, QualitySnapshotFact } from "../types";
import { safeRate } from "../utils/format";
import { matchOrg, type MetricFilter } from "./common";

export type QualityBranch = "int" | "npd";

export function issueTotal(s: QualitySnapshotFact): number {
  return s.bug + s.vuln + s.smell;
}

/** 每系统在 f.end 前的最新快照 */
export function latestSnapshots(data: MockData, f: MetricFilter, branch: QualityBranch = "int"): QualitySnapshotFact[] {
  const latest = new Map<string, QualitySnapshotFact>();
  for (const s of data.qualitySnapshots) {
    if (s.branch !== branch || s.weekStart > f.end || !matchOrg(s, f)) continue;
    const cur = latest.get(s.systemId);
    if (!cur || s.weekStart > cur.weekStart) latest.set(s.systemId, s);
  }
  return [...latest.values()];
}

/** 窗口内快照（趋势用） */
export function windowSnapshots(data: MockData, f: MetricFilter, branch: QualityBranch = "int"): QualitySnapshotFact[] {
  return data.qualitySnapshots.filter((s) => s.branch === branch && s.weekStart >= f.start && s.weekStart <= f.end && matchOrg(s, f));
}

export interface QualityKpis {
  loc: number;
  newLoc: number;
  issues: number;
  issuePerKloc: number | null;
  fixRate: number | null;
  fixed: number;
  debtRatio: number | null;
  techDebtHours: number;
  coverageLine: number | null;
  duplication: number | null;
  newIssues: number;
  gateFailed: number;
  gateTotal: number;
  hotspotReviewRate: number | null;
}

export function qualityKpis(data: MockData, f: MetricFilter, branch: QualityBranch = "int"): QualityKpis {
  const latest = latestSnapshots(data, f, branch);
  const win = windowSnapshots(data, f, branch);
  const loc = latest.reduce((a, s) => a + s.loc, 0);
  const issues = latest.reduce((a, s) => a + issueTotal(s), 0);
  const fixed = win.reduce((a, s) => a + s.resolvedInWeek, 0);
  const newIssues = win.reduce((a, s) => a + s.newIssuesInWeek, 0);
  const newLoc = win.reduce((a, s) => a + s.newLoc, 0);
  const debt = latest.reduce((a, s) => a + s.techDebtHours, 0);
  const hotspots = latest.reduce((a, s) => a + s.hotspots, 0);
  const reviewed = latest.reduce((a, s) => a + s.hotspotsReviewed, 0);
  // 覆盖率/重复率：按代码行加权
  const covW = latest.reduce((a, s) => a + s.coverageLine * s.loc, 0);
  const dupW = latest.reduce((a, s) => a + s.duplication * s.loc, 0);
  return {
    loc,
    newLoc,
    issues,
    issuePerKloc: loc ? issues / (loc / 1000) : null,
    fixRate: safeRate(fixed, fixed + issues),
    fixed,
    debtRatio: loc ? (debt / (loc * 0.5)) * 100 : null,
    techDebtHours: debt,
    coverageLine: loc ? covW / loc : null,
    duplication: loc ? dupW / loc : null,
    newIssues,
    gateFailed: latest.filter((s) => !s.gatePassed).length,
    gateTotal: latest.length,
    hotspotReviewRate: safeRate(reviewed, hotspots),
  };
}

/** 系统质量一览（含质量阈状态） */
export function systemQualityRows(data: MockData, f: MetricFilter, branch: QualityBranch = "int") {
  const nameOf = new Map(data.systems.map((s) => [s.systemId, s.systemName]));
  return latestSnapshots(data, f, branch)
    .map((s) => ({
      systemId: s.systemId,
      name: nameOf.get(s.systemId) ?? s.systemId,
      loc: s.loc,
      issues: issueTotal(s),
      issuePerKloc: issueTotal(s) / (s.loc / 1000),
      bug: s.bug,
      vuln: s.vuln,
      smell: s.smell,
      blocker: s.blocker,
      coverageLine: s.coverageLine,
      duplication: s.duplication,
      debtRatio: (s.techDebtHours / (s.loc * 0.5)) * 100,
      gatePassed: s.gatePassed,
      hotspotReviewRate: safeRate(s.hotspotsReviewed, s.hotspots),
      snapshot: s,
    }))
    .sort((a, b) => b.issuePerKloc - a.issuePerKloc);
}

/** 问题分布（类型 / 等级） */
export function issueDistribution(data: MockData, f: MetricFilter, branch: QualityBranch = "int") {
  const latest = latestSnapshots(data, f, branch);
  const sum = (k: keyof QualitySnapshotFact) => latest.reduce((a, s) => a + (s[k] as number), 0);
  return {
    byType: [
      { name: "Bug", value: sum("bug") },
      { name: "漏洞", value: sum("vuln") },
      { name: "坏味道", value: sum("smell") },
    ],
    bySeverity: [
      { name: "阻断", value: sum("blocker") },
      { name: "严重", value: sum("critical") },
      { name: "主要", value: sum("major") },
      { name: "次要", value: sum("minor") },
    ],
  };
}

/** 周度趋势：问题密度 / 覆盖率 / 技术债 / 新增问题 */
export function qualityTrend(data: MockData, f: MetricFilter, branch: QualityBranch = "int") {
  const win = windowSnapshots(data, f, branch);
  const byWeek = new Map<string, QualitySnapshotFact[]>();
  for (const s of win) {
    const l = byWeek.get(s.weekStart) ?? [];
    l.push(s);
    byWeek.set(s.weekStart, l);
  }
  const labels = [...byWeek.keys()].sort();
  return {
    labels,
    density: labels.map((w) => {
      const list = byWeek.get(w)!;
      const loc = list.reduce((a, s) => a + s.loc, 0);
      return loc ? Math.round((list.reduce((a, s) => a + issueTotal(s), 0) / (loc / 1000)) * 100) / 100 : null;
    }),
    coverage: labels.map((w) => {
      const list = byWeek.get(w)!;
      const loc = list.reduce((a, s) => a + s.loc, 0);
      return loc ? Math.round((list.reduce((a, s) => a + s.coverageLine * s.loc, 0) / loc) * 10) / 10 : null;
    }),
    newIssues: labels.map((w) => byWeek.get(w)!.reduce((a, s) => a + s.newIssuesInWeek, 0)),
    debtHours: labels.map((w) => byWeek.get(w)!.reduce((a, s) => a + s.techDebtHours, 0)),
    newLoc: labels.map((w) => byWeek.get(w)!.reduce((a, s) => a + s.newLoc, 0)),
  };
}

export function scanLocBySystem(data: MockData, f: MetricFilter) {
  const nameOf = new Map(data.systems.map((s) => [s.systemId, s.systemName]));
  const int = latestSnapshots(data, f, "int");
  const npdBy = new Map(latestSnapshots(data, f, "npd").map((s) => [s.systemId, s]));
  return int
    .map((s) => ({
      systemId: s.systemId,
      name: nameOf.get(s.systemId) ?? s.systemId,
      int: s.loc,
      npd: npdBy.get(s.systemId)?.loc ?? 0,
    }))
    .sort((a, b) => b.int - a.int);
}
