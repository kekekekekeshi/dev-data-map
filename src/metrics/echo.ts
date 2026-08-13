/** 回音壁模块指标（问题工单） */
import type { MockData, TicketFact } from "../types";
import { TICKET_TIMEOUT_HOURS } from "../mock/catalog";
import { safeRate } from "../utils/format";
import { avg, matchOrg, makeSeries, bucketOf, type MetricFilter } from "./common";

function dateOf(t: TicketFact): string {
  return t.createdAt.slice(0, 10);
}

export function ticketsOf(data: MockData, f: MetricFilter): TicketFact[] {
  return data.tickets.filter((t) => {
    const d = dateOf(t);
    return d >= f.start && d <= f.end && matchOrg(t, f);
  });
}

export interface EchoKpis {
  /** 平台累计承接（截至 f.end，不限起点） */
  cumulative: number;
  tickets: number;
  avgResponseHours: number | null;
  avgResolveHours: number | null;
  timeoutCount: number;
  timeoutRate: number | null;
  unresponded: number;
}

export function echoKpis(data: MockData, f: MetricFilter): EchoKpis {
  const rows = ticketsOf(data, f);
  const cumulative = data.tickets.filter((t) => dateOf(t) <= f.end && matchOrg(t, f)).length;
  const responded = rows.filter((t) => t.responseHours !== undefined);
  const resolved = rows.filter((t) => t.resolveHours !== undefined);
  const timeout = resolved.filter((t) => t.isTimeout).length;
  return {
    cumulative,
    tickets: rows.length,
    avgResponseHours: avg(responded.map((t) => t.responseHours!)),
    avgResolveHours: avg(resolved.map((t) => t.resolveHours!)),
    timeoutCount: timeout,
    timeoutRate: safeRate(timeout, resolved.length),
    unresponded: rows.filter((t) => t.responseHours === undefined).length,
  };
}

/** 累计处理趋势（面积图） */
export function cumulativeTrend(data: MockData, f: MetricFilter) {
  const { labels, index } = makeSeries(f);
  const perBucket = labels.map(() => 0);
  for (const t of data.tickets) {
    if (!matchOrg(t, f)) continue;
    const i = index.get(bucketOf(dateOf(t), f));
    if (i !== undefined) perBucket[i] += 1;
  }
  const before = data.tickets.filter((t) => matchOrg(t, f) && dateOf(t) < f.start).length;
  let acc = before;
  return { labels, values: perBucket.map((v) => (acc += v)) };
}

/** 响应时效趋势 */
export function responseTrend(data: MockData, f: MetricFilter) {
  const rows = ticketsOf(data, f).filter((t) => t.responseHours !== undefined);
  const { labels, index } = makeSeries(f);
  const sum = labels.map(() => 0);
  const cnt = labels.map(() => 0);
  for (const t of rows) {
    const i = index.get(bucketOf(dateOf(t), f));
    if (i === undefined) continue;
    sum[i] += t.responseHours!;
    cnt[i] += 1;
  }
  return { labels, values: labels.map((_, i) => (cnt[i] ? Math.round((sum[i] / cnt[i]) * 10) / 10 : null)) };
}

/** 各系统：工单量与响应时效 */
export function systemTicketRows(data: MockData, f: MetricFilter) {
  const nameOf = new Map(data.systems.map((s) => [s.systemId, s.systemName]));
  const byId = new Map<string, TicketFact[]>();
  for (const t of ticketsOf(data, f)) {
    const l = byId.get(t.systemId) ?? [];
    l.push(t);
    byId.set(t.systemId, l);
  }
  return [...byId.entries()]
    .map(([systemId, list]) => {
      const responded = list.filter((t) => t.responseHours !== undefined);
      const resolved = list.filter((t) => t.resolveHours !== undefined);
      return {
        systemId,
        name: nameOf.get(systemId) ?? systemId,
        tickets: list.length,
        avgResponseHours: avg(responded.map((t) => t.responseHours!)),
        timeoutRate: safeRate(resolved.filter((t) => t.isTimeout).length, resolved.length),
      };
    })
    .sort((a, b) => b.tickets - a.tickets);
}

/** 各处室：所辖系统聚合（加权） */
export function officeTicketRows(data: MockData, f: MetricFilter) {
  return data.offices
    .map((o) => {
      const list = ticketsOf(data, { ...f, officeId: o.officeId, systemId: undefined });
      const responded = list.filter((t) => t.responseHours !== undefined);
      const resolved = list.filter((t) => t.resolveHours !== undefined);
      const timeout = resolved.filter((t) => t.isTimeout).length;
      return {
        officeId: o.officeId,
        name: o.officeName,
        tickets: list.length,
        avgResponseHours: avg(responded.map((t) => t.responseHours!)),
        timeoutCount: timeout,
        resolved: resolved.length,
        timeoutRate: safeRate(timeout, resolved.length),
      };
    })
    .sort((a, b) => b.tickets - a.tickets);
}

export function timeoutTickets(data: MockData, f: MetricFilter) {
  return ticketsOf(data, f).filter((t) => t.isTimeout);
}

export { TICKET_TIMEOUT_HOURS };
