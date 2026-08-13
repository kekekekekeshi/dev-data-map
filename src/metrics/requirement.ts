/** 需求模块指标（数据来源：研发平台、回音壁） */
import type { MockData, Requirement, ReqStage } from "../types";
import { REQ_STAGES } from "../types";
import { ANCHOR, diffDays, monthOf } from "../utils/date";
import { DEFECT_WINDOW_DAYS } from "../mock/catalog";
import { safeRate } from "../utils/format";
import { inPeriod, matchOrg, rateSeries, makeSeries, bucketOf, type MetricFilter } from "./common";

function reqMatch(r: Requirement, f: MetricFilter): boolean {
  if (!matchOrg(r, f)) return false;
  if (f.projectId && r.projectId !== f.projectId) return false;
  if (f.demandDept && r.demandDept !== f.demandDept) return false;
  return true;
}

export function reqsOf(data: MockData, f: MetricFilter): Requirement[] {
  return data.requirements.filter((r) => reqMatch(r, f));
}

/* ---------- 1. 需求按期完成率 ---------- */

export interface OnTimeStats {
  planned: number;
  onTime: number;
  rate: number | null;
}

/** 口径：计划 INT 完成日落在期间的需求；按期 = 实际完成且不晚于计划 */
export function onTimeStats(data: MockData, f: MetricFilter): OnTimeStats {
  const rows = reqsOf(data, f).filter((r) => inPeriod(r.intPlannedAt, f));
  const onTime = rows.filter((r) => r.intDoneAt && r.intDoneAt <= r.intPlannedAt).length;
  return { planned: rows.length, onTime, rate: safeRate(onTime, rows.length) };
}

export function onTimeTrend(data: MockData, f: MetricFilter) {
  const rows = reqsOf(data, f).filter((r) => inPeriod(r.intPlannedAt, f));
  return rateSeries(rows, f, (r) => r.intPlannedAt, (r) => (r.intDoneAt && r.intDoneAt <= r.intPlannedAt ? 1 : 0), () => 1);
}

export function onTimeByOffice(data: MockData, f: MetricFilter) {
  return data.offices.map((o) => {
    const s = onTimeStats(data, { ...f, officeId: o.officeId, systemId: undefined });
    return { officeId: o.officeId, name: o.officeName, ...s };
  });
}

export function onTimeBySystem(data: MockData, f: MetricFilter) {
  return data.systems
    .filter((s) => !f.officeId || s.officeId === f.officeId)
    .map((s) => ({ systemId: s.systemId, name: s.systemName, ...onTimeStats(data, { ...f, systemId: s.systemId }) }));
}

/** 逾期需求清单（含计划在期间但未按期/未完成的） */
export function overdueList(data: MockData, f: MetricFilter): Requirement[] {
  return reqsOf(data, f)
    .filter((r) => inPeriod(r.intPlannedAt, f))
    .filter((r) => !(r.intDoneAt && r.intDoneAt <= r.intPlannedAt))
    .sort((a, b) => (a.intPlannedAt < b.intPlannedAt ? -1 : 1));
}

/* ---------- 2. 上线需求缺陷率 ---------- */

export interface DefectRateStats {
  released: number;
  defects: number;
  /** 件/需求 */
  rate: number | null;
}

/** 口径：期间上线的需求；缺陷 = 挂对应版本、上线后 14 天内反馈的有效缺陷 */
export function defectRateStats(data: MockData, f: MetricFilter): DefectRateStats {
  const released = reqsOf(data, f).filter((r) => r.releasedAt && inPeriod(r.releasedAt, f));
  const relIds = new Set(released.map((r) => r.releaseId));
  const defects = data.defects.filter(
    (d) => d.releaseId && relIds.has(d.releaseId) && matchOrg(d, f) && diffDays(d.createdAt, ANCHOR) >= 0,
  );
  return { released: released.length, defects: defects.length, rate: released.length ? defects.length / released.length : null };
}

export function defectRateTrend(data: MockData, f: MetricFilter) {
  const { labels, index } = makeSeries(f);
  const released = labels.map(() => 0);
  const defects = labels.map(() => 0);
  const relMonthById = new Map<string, string>();
  for (const r of reqsOf(data, f)) {
    if (!r.releasedAt || !inPeriod(r.releasedAt, f)) continue;
    const i = index.get(bucketOf(r.releasedAt, f));
    if (i === undefined) continue;
    released[i] += 1;
    if (r.releaseId) relMonthById.set(r.releaseId, bucketOf(r.releasedAt, f));
  }
  for (const d of data.defects) {
    if (!d.releaseId || !matchOrg(d, f)) continue;
    const bucket = relMonthById.get(d.releaseId);
    if (!bucket) continue;
    const i = index.get(bucket);
    if (i !== undefined) defects[i] += 1;
  }
  return { labels, released, defects, rates: labels.map((_, i) => (released[i] ? defects[i] / released[i] : null)) };
}

/** 版本缺陷清单（期间上线版本 + 14 天窗口内缺陷） */
export function releaseDefects(data: MockData, f: MetricFilter) {
  const released = reqsOf(data, f).filter((r) => r.releasedAt && inPeriod(r.releasedAt, f));
  const relIds = new Set(released.map((r) => r.releaseId));
  return data.defects.filter((d) => d.releaseId && relIds.has(d.releaseId));
}

void DEFECT_WINDOW_DAYS;

/* ---------- 3. 需求积压监测 ---------- */

export const AGE_BUCKETS = [
  { key: "b30", label: "≤30 天", min: 0, max: 30 },
  { key: "b60", label: "30-60 天", min: 31, max: 60 },
  { key: "b120", label: "60-120 天", min: 61, max: 120 },
  { key: "b200", label: "120-200 天", min: 121, max: 200 },
  { key: "b200p", label: ">200 天", min: 201, max: 99999 },
] as const;

export type AgeBucketKey = (typeof AGE_BUCKETS)[number]["key"];

export function backlogAge(r: Requirement): number {
  return diffDays(r.submittedAt, ANCHOR);
}

export function backlogOf(data: MockData, f: MetricFilter): Requirement[] {
  return reqsOf(data, f).filter((r) => r.stage !== "已上线");
}

/** 时点积压：date 当日已提出且未上线（用于环比） */
export function backlogAsOf(data: MockData, f: MetricFilter, date: string): number {
  return reqsOf(data, f).filter((r) => r.submittedAt <= date && (!r.releasedAt || r.releasedAt > date)).length;
}

export function backlogBuckets(data: MockData, f: MetricFilter) {
  const rows = backlogOf(data, f);
  return AGE_BUCKETS.map((b) => ({
    ...b,
    count: rows.filter((r) => backlogAge(r) >= b.min && backlogAge(r) <= b.max).length,
  }));
}

/** 积压矩阵：按处室或系统 × 账龄段 */
export function backlogMatrix(data: MockData, f: MetricFilter, by: "office" | "system") {
  const rows = backlogOf(data, f);
  const groups = by === "office"
    ? data.offices.map((o) => ({ id: o.officeId, name: o.officeName }))
    : data.systems.filter((s) => !f.officeId || s.officeId === f.officeId).map((s) => ({ id: s.systemId, name: s.systemName }));
  return groups
    .map((g) => {
      const list = rows.filter((r) => (by === "office" ? r.officeId === g.id : r.systemId === g.id));
      return {
        ...g,
        total: list.length,
        buckets: AGE_BUCKETS.map((b) => list.filter((r) => backlogAge(r) >= b.min && backlogAge(r) <= b.max).length),
      };
    })
    .filter((g) => g.total > 0)
    .sort((a, b) => b.total - a.total);
}

export function backlogList(data: MockData, f: MetricFilter, bucket?: AgeBucketKey): Requirement[] {
  const b = bucket ? AGE_BUCKETS.find((x) => x.key === bucket) : undefined;
  return backlogOf(data, f)
    .filter((r) => !b || (backlogAge(r) >= b.min && backlogAge(r) <= b.max))
    .sort((a, b2) => backlogAge(b2) - backlogAge(a));
}

/* ---------- 4. 需求平均处理周期 ---------- */

export function avgLeadDays(data: MockData, f: MetricFilter): number | null {
  const rows = reqsOf(data, f).filter((r) => r.releasedAt && inPeriod(r.releasedAt, f));
  if (!rows.length) return null;
  return rows.reduce((a, r) => a + diffDays(r.submittedAt, r.releasedAt!), 0) / rows.length;
}

export function leadTrend(data: MockData, f: MetricFilter) {
  const rows = reqsOf(data, f).filter((r) => r.releasedAt && inPeriod(r.releasedAt, f));
  const { labels, index } = makeSeries(f);
  const sum = labels.map(() => 0);
  const cnt = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.releasedAt!, f));
    if (i === undefined) continue;
    sum[i] += diffDays(r.submittedAt, r.releasedAt!);
    cnt[i] += 1;
  }
  return { labels, values: labels.map((_, i) => (cnt[i] ? sum[i] / cnt[i] : null)) };
}

/* ---------- 5. 需求数量月度趋势 ---------- */

export function monthlyReqTrend(data: MockData, f: MetricFilter) {
  const rows = reqsOf(data, f);
  const { labels, index } = makeSeries({ ...f, granularity: "month" });
  const added = labels.map(() => 0);
  const released = labels.map(() => 0);
  for (const r of rows) {
    const ai = index.get(monthOf(r.submittedAt));
    if (ai !== undefined) added[ai] += 1;
    if (r.releasedAt) {
      const ri = index.get(monthOf(r.releasedAt));
      if (ri !== undefined) released[ri] += 1;
    }
  }
  // 在途：月末时点已提出且未上线
  const inflight = labels.map((m) => {
    const monthEnd = `${m}-31`;
    return rows.filter((r) => r.submittedAt <= monthEnd && (!r.releasedAt || r.releasedAt > monthEnd)).length;
  });
  return { labels, added, released, inflight };
}

/** 某月的需求清单（新增/上线/在途） */
export function monthReqList(data: MockData, f: MetricFilter, month: string, kind: "added" | "released" | "inflight") {
  const rows = reqsOf(data, f);
  const monthEnd = `${month}-31`;
  if (kind === "added") return rows.filter((r) => monthOf(r.submittedAt) === month);
  if (kind === "released") return rows.filter((r) => r.releasedAt && monthOf(r.releasedAt) === month);
  return rows.filter((r) => r.submittedAt <= monthEnd && (!r.releasedAt || r.releasedAt > monthEnd));
}

/* ---------- 6. 需求整体进展 ---------- */

export function stageDistribution(data: MockData, f: MetricFilter) {
  const rows = reqsOf(data, f);
  return REQ_STAGES.map((stage) => ({ stage, count: rows.filter((r) => r.stage === stage).length }));
}

export function stageList(data: MockData, f: MetricFilter, stage: ReqStage): Requirement[] {
  return reqsOf(data, f)
    .filter((r) => r.stage === stage)
    .sort((a, b) => (a.stageEnteredAt < b.stageEnteredAt ? -1 : 1));
}

/* ---------- 7. 需求规模与进度（主需求维度） ---------- */

export function mainProgress(data: MockData, f: MetricFilter, by: "office" | "demandDept") {
  const groups = new Map<string, { name: string; total: number; done: number }>();
  for (const m of data.mainReqs) {
    if (f.officeId && m.leadOfficeId !== f.officeId) continue;
    const key = by === "office" ? m.leadOfficeId : m.demandDept;
    const name = by === "office" ? data.offices.find((o) => o.officeId === key)?.officeName ?? key : key;
    const g = groups.get(key) ?? { name, total: 0, done: 0 };
    g.total += m.subCount;
    g.done += m.doneCount;
    groups.set(key, g);
  }
  return [...groups.entries()]
    .map(([id, g]) => ({ id, ...g, rate: safeRate(g.done, g.total) }))
    .sort((a, b) => b.total - a.total);
}

/* ---------- 8/9. 环节耗时监测 ---------- */

const DONE_STAGES = REQ_STAGES.slice(0, -1) as readonly Exclude<ReqStage, "已上线">[];

/** 某需求某环节耗时（天）；未完成环节返回 undefined */
export function stageDuration(r: Requirement, stage: Exclude<ReqStage, "已上线">): number | undefined {
  const idx = DONE_STAGES.indexOf(stage);
  const enter = idx === 0 ? r.submittedAt : r.stageDoneAt[DONE_STAGES[idx - 1]];
  const done = r.stageDoneAt[stage];
  if (!enter || !done) return undefined;
  return diffDays(enter, done);
}

/** 环节耗时构成（均值）：scope=released 已上线口径 / inflight 在途口径 */
export function stageDurationAvg(data: MockData, f: MetricFilter, scope: "released" | "inflight") {
  const rows = reqsOf(data, f).filter((r) => (scope === "released" ? r.stage === "已上线" && r.releasedAt && inPeriod(r.releasedAt, f) : r.stage !== "已上线"));
  return DONE_STAGES.map((stage) => {
    const ds = rows.map((r) => stageDuration(r, stage)).filter((x): x is number => x !== undefined);
    return { stage, avgDays: ds.length ? ds.reduce((a, b) => a + b, 0) / ds.length : null, count: ds.length };
  });
}

/** 环节耗时月度趋势（按环节完成月份归组） */
export function stageDurationTrend(data: MockData, f: MetricFilter, scope: "released" | "inflight") {
  const rows = reqsOf(data, f).filter((r) => (scope === "released" ? r.stage === "已上线" : r.stage !== "已上线"));
  const { labels, index } = makeSeries({ ...f, granularity: "month" });
  const series = DONE_STAGES.map((stage) => {
    const sum = labels.map(() => 0);
    const cnt = labels.map(() => 0);
    for (const r of rows) {
      const done = r.stageDoneAt[stage];
      if (!done) continue;
      const i = index.get(monthOf(done));
      if (i === undefined) continue;
      const d = stageDuration(r, stage);
      if (d === undefined) continue;
      sum[i] += d;
      cnt[i] += 1;
    }
    return { name: stage, data: labels.map((_, i) => (cnt[i] ? Math.round((sum[i] / cnt[i]) * 10) / 10 : null)) };
  });
  return { labels, series };
}

/** 当前环节停留天数 */
export function stageStayDays(r: Requirement): number {
  return diffDays(r.stageEnteredAt, ANCHOR);
}
