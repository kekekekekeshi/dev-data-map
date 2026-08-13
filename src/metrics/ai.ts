/** AI 编程模块指标（CodeBuddy 研效） */
import type { AiUsageFact, MockData } from "../types";
import { safeRate } from "../utils/format";
import { inPeriod, matchOrg, rateSeries, makeSeries, bucketOf, type MetricFilter } from "./common";

export type AiUnit = "count" | "lines" | "chars";

export const AI_UNIT_LABELS: Record<AiUnit, string> = { count: "按次", lines: "按行", chars: "按字符" };

export function aiRowsOf(data: MockData, f: MetricFilter): AiUsageFact[] {
  return data.aiUsage.filter((r) => inPeriod(r.date, f) && matchOrg(r, f));
}

function genOf(r: AiUsageFact, u: AiUnit): number {
  return u === "count" ? r.genCount : u === "lines" ? r.genLines : r.genChars;
}
function acceptOf(r: AiUsageFact, u: AiUnit): number {
  return u === "count" ? r.acceptCount : u === "lines" ? r.acceptLines : r.acceptChars;
}

export interface AiKpis {
  totalActive: number;
  completionActive: number;
  chatActive: number;
  chats: number;
  commands: number;
  contextRefs: number;
  postChatOps: number;
  gen: number;
  accept: number;
  acceptRate: number | null;
  aiLines: number;
  newLines: number;
  genRate: number | null;
}

export function aiKpis(data: MockData, f: MetricFilter, unit: AiUnit = "count"): AiKpis {
  const rows = aiRowsOf(data, f);
  const total = new Set<string>();
  const comp = new Set<string>();
  const chat = new Set<string>();
  let chats = 0, commands = 0, contextRefs = 0, postChatOps = 0, gen = 0, accept = 0, aiLines = 0, newLines = 0;
  for (const r of rows) {
    if (r.usedCompletion || r.usedChat) total.add(r.personId);
    if (r.usedCompletion) comp.add(r.personId);
    if (r.usedChat) chat.add(r.personId);
    chats += r.chats;
    commands += r.commands;
    contextRefs += r.contextRefs;
    postChatOps += r.postChatOps;
    gen += genOf(r, unit);
    accept += acceptOf(r, unit);
    aiLines += r.aiLines;
    newLines += r.newLines;
  }
  return {
    totalActive: total.size,
    completionActive: comp.size,
    chatActive: chat.size,
    chats,
    commands,
    contextRefs,
    postChatOps,
    gen,
    accept,
    acceptRate: safeRate(accept, gen),
    aiLines,
    newLines,
    genRate: safeRate(aiLines, newLines),
  };
}

/** 活跃用户趋势（去重按桶） */
export function activeTrend(data: MockData, f: MetricFilter) {
  const rows = aiRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const total = labels.map(() => new Set<string>());
  const comp = labels.map(() => new Set<string>());
  const chat = labels.map(() => new Set<string>());
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    if (r.usedCompletion || r.usedChat) total[i].add(r.personId);
    if (r.usedCompletion) comp[i].add(r.personId);
    if (r.usedChat) chat[i].add(r.personId);
  }
  return {
    labels,
    total: total.map((s) => s.size),
    completion: comp.map((s) => s.size),
    chat: chat.map((s) => s.size),
  };
}

export function acceptRateTrend(data: MockData, f: MetricFilter, unit: AiUnit = "count") {
  return rateSeries(aiRowsOf(data, f), f, (r) => r.date, (r) => acceptOf(r, unit), (r) => genOf(r, unit));
}

export function genRateTrend(data: MockData, f: MetricFilter) {
  return rateSeries(aiRowsOf(data, f), f, (r) => r.date, (r) => r.aiLines, (r) => r.newLines);
}

export function genAcceptTrend(data: MockData, f: MetricFilter, unit: AiUnit = "count") {
  const rows = aiRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const gen = labels.map(() => 0);
  const accept = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    gen[i] += genOf(r, unit);
    accept[i] += acceptOf(r, unit);
  }
  return { labels, gen, accept };
}

export function chatUsageTrend(data: MockData, f: MetricFilter) {
  const rows = aiRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const chats = labels.map(() => 0);
  const commands = labels.map(() => 0);
  const contextRefs = labels.map(() => 0);
  const postChatOps = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    chats[i] += r.chats;
    commands[i] += r.commands;
    contextRefs[i] += r.contextRefs;
    postChatOps[i] += r.postChatOps;
  }
  return { labels, chats, commands, contextRefs, postChatOps };
}

export function aiCodeTrend(data: MockData, f: MetricFilter) {
  const rows = aiRowsOf(data, f);
  const { labels, index } = makeSeries(f);
  const ai = labels.map(() => 0);
  const other = labels.map(() => 0);
  for (const r of rows) {
    const i = index.get(bucketOf(r.date, f));
    if (i === undefined) continue;
    ai[i] += r.aiLines;
    other[i] += r.newLines - r.aiLines;
  }
  return { labels, ai, other };
}

/** 处室排名：活跃用户/活跃率/生成率/采纳率 */
export function officeAiRank(data: MockData, f: MetricFilter, unit: AiUnit = "count") {
  return data.offices
    .map((o) => {
      const k = aiKpis(data, { ...f, officeId: o.officeId }, unit);
      const headcount = data.persons.filter((p) => p.officeId === o.officeId && p.active).length;
      return {
        officeId: o.officeId,
        name: o.officeName,
        headcount,
        ...k,
        activeRate: safeRate(k.totalActive, headcount),
      };
    })
    .sort((a, b) => (b.activeRate ?? 0) - (a.activeRate ?? 0));
}

/** 人员明细（受权限约束调用） */
export function personAiRank(data: MockData, f: MetricFilter, unit: AiUnit = "count") {
  const rows = aiRowsOf(data, f);
  const byPerson = new Map<string, { gen: number; accept: number; ai: number; total: number; days: number }>();
  for (const r of rows) {
    const g = byPerson.get(r.personId) ?? { gen: 0, accept: 0, ai: 0, total: 0, days: 0 };
    g.gen += genOf(r, unit);
    g.accept += acceptOf(r, unit);
    g.ai += r.aiLines;
    g.total += r.newLines;
    if (r.usedCompletion || r.usedChat) g.days += 1;
    byPerson.set(r.personId, g);
  }
  const nameOf = new Map(data.persons.map((p) => [p.personId, p.name]));
  return [...byPerson.entries()]
    .map(([personId, g]) => ({
      personId,
      name: nameOf.get(personId) ?? personId,
      activeDays: g.days,
      gen: g.gen,
      accept: g.accept,
      acceptRate: safeRate(g.accept, g.gen),
      aiLines: g.ai,
      newLines: g.total,
      genRate: safeRate(g.ai, g.total),
    }))
    .sort((a, b) => (b.acceptRate ?? 0) - (a.acceptRate ?? 0));
}

/** 人员采纳率分布（直方图，10 个桶） */
export function acceptRateHistogram(data: MockData, f: MetricFilter) {
  const persons = personAiRank(data, f);
  const buckets = Array.from({ length: 10 }, (_, i) => ({ label: `${i * 5 + 10}-${i * 5 + 15}%`, min: i * 5 + 10, max: i * 5 + 15, count: 0 }));
  for (const p of persons) {
    if (p.acceptRate === null || p.gen < 50) continue;
    const b = buckets.find((x) => p.acceptRate! >= x.min && p.acceptRate! < x.max) ?? (p.acceptRate >= 60 ? buckets[9] : buckets[0]);
    b.count += 1;
  }
  return buckets;
}

/** 个人日明细（下钻终点） */
export function personAiDaily(data: MockData, f: MetricFilter, personId: string) {
  return aiRowsOf(data, { ...f, personId }).sort((a, b) => (a.date > b.date ? -1 : 1));
}
