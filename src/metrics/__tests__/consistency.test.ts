/**
 * 指标口径一致性测试：
 * 1) 上卷恒等：Σ处室 = 部门
 * 2) 下钻恒等：清单行数 = 图表数值
 * 3) 加权率口径（非平均的平均）
 */
import { describe, expect, it } from "vitest";
import { buildMockData } from "../../mock/generate";
import { ANCHOR, DATA_START } from "../../utils/date";
import type { MetricFilter } from "../common";
import { aiKpis, officeAiRank, personAiDaily } from "../ai";
import { backlogBuckets, backlogList, backlogOf, monthlyReqTrend, monthReqList, onTimeByOffice, onTimeStats, overdueList, stageDistribution, stageList } from "../requirement";
import { commitRowsOf, repoKpis, personEfficiency, iterationDelivery, iterationLateList } from "../repo";
import { envStats, pipelineKpis, runsOf } from "../pipeline";
import { issueDistribution, qualityKpis, systemQualityRows } from "../quality";
import { defectsOf, officeDefectDist, testKpis } from "../testing";
import { echoKpis, officeTicketRows, systemTicketRows, ticketsOf, timeoutTickets } from "../echo";
import { alertKpis, alertsBySystem } from "../monitor";
import { deriveCommitDetails } from "../../mock/derive";

const data = buildMockData();
const FULL: MetricFilter = { start: DATA_START, end: ANCHOR, granularity: "month" };
const Q: MetricFilter = { start: "2026-05-15", end: ANCHOR, granularity: "week" };

describe("上卷恒等：Σ处室 = 部门", () => {
  it("需求按期完成率的分子分母", () => {
    const whole = onTimeStats(data, FULL);
    const parts = onTimeByOffice(data, FULL);
    expect(parts.reduce((a, p) => a + p.planned, 0)).toBe(whole.planned);
    expect(parts.reduce((a, p) => a + p.onTime, 0)).toBe(whole.onTime);
  });

  it("AI 生成/采纳总量", () => {
    const whole = aiKpis(data, Q);
    const parts = officeAiRank(data, Q);
    expect(parts.reduce((a, p) => a + p.gen, 0)).toBe(whole.gen);
    expect(parts.reduce((a, p) => a + p.accept, 0)).toBe(whole.accept);
  });

  it("缺陷 / 工单 / 告警总量", () => {
    expect(officeDefectDist(data, Q).reduce((a, o) => a + o.count, 0)).toBe(defectsOf(data, Q).length);
    expect(officeTicketRows(data, Q).reduce((a, o) => a + o.tickets, 0)).toBe(ticketsOf(data, Q).length);
    const sys = alertsBySystem(data, Q, 999);
    expect(sys.reduce((a, s) => a + s.total, 0)).toBe(alertKpis(data, Q).total);
  });
});

describe("下钻恒等：清单行数 = 图表数值", () => {
  it("积压账龄段清单", () => {
    const buckets = backlogBuckets(data, FULL);
    for (const b of buckets) {
      expect(backlogList(data, FULL, b.key).length).toBe(b.count);
    }
    expect(buckets.reduce((a, b) => a + b.count, 0)).toBe(backlogOf(data, FULL).length);
  });

  it("逾期需求清单 = 计划数 - 按期数", () => {
    const s = onTimeStats(data, Q);
    expect(overdueList(data, Q).length).toBe(s.planned - s.onTime);
  });

  it("月度趋势的月份清单", () => {
    const t = monthlyReqTrend(data, FULL);
    const m = t.labels[6];
    expect(monthReqList(data, FULL, m, "added").length).toBe(t.added[6]);
    expect(monthReqList(data, FULL, m, "released").length).toBe(t.released[6]);
  });

  it("环节分布清单", () => {
    for (const { stage, count } of stageDistribution(data, FULL)) {
      expect(stageList(data, FULL, stage).length).toBe(count);
    }
  });

  it("迭代未按时合入清单", () => {
    const iters = iterationDelivery(data, FULL);
    const target = iters[Math.floor(iters.length / 2)];
    const late = iterationLateList(data, FULL, target.iterationId);
    expect(late.length).toBe(target.planned - target.onTime);
  });

  it("超时工单清单", () => {
    const k = echoKpis(data, Q);
    expect(timeoutTickets(data, Q).length).toBe(k.timeoutCount);
  });

  it("Commit 明细派生受聚合约束", () => {
    const rows = commitRowsOf(data, { ...Q, personId: "P-ZGD" });
    const details = deriveCommitDetails(data, rows, 100000);
    expect(details.length).toBe(rows.reduce((a, r) => a + r.commits, 0));
    const largeSum = rows.reduce((a, r) => a + r.largeCommits, 0);
    expect(details.filter((d) => d.isLarge).length).toBe(largeSum);
  });
});

describe("加权率口径", () => {
  it("补全采纳率 = Σ采纳 ÷ Σ生成（≠ 个人采纳率均值）", () => {
    const k = aiKpis(data, Q);
    expect(k.acceptRate).not.toBeNull();
    expect(k.acceptRate!).toBeCloseTo((k.accept / k.gen) * 100, 6);
  });

  it("个人日明细求和 = 个人聚合", () => {
    const daily = personAiDaily(data, Q, "P-WXK");
    const one = aiKpis(data, { ...Q, personId: "P-WXK" });
    expect(daily.reduce((a, r) => a + r.genCount, 0)).toBe(one.gen);
  });
});

describe("指标可用性冒烟", () => {
  it("各模块 KPI 可计算且在合理区间", () => {
    const repo = repoKpis(data, Q);
    expect(repo.activeDevs).toBeGreaterThan(100);
    expect(repo.largeRate).toBeGreaterThan(2);

    const pipe = pipelineKpis(data, Q);
    expect(pipe.successRate).toBeGreaterThan(70);
    expect(envStats(data, Q).length).toBe(3);
    expect(runsOf(data, Q).length).toBeGreaterThan(1000);

    const q = qualityKpis(data, Q);
    expect(q.loc).toBeGreaterThan(1000000);
    expect(q.issuePerKloc).toBeGreaterThan(1);
    expect(systemQualityRows(data, Q).length).toBe(36);
    const dist = issueDistribution(data, Q);
    expect(dist.byType.reduce((a, x) => a + x.value, 0)).toBe(dist.bySeverity.reduce((a, x) => a + x.value, 0));

    const t = testKpis(data, Q);
    expect(t.passRate).toBeGreaterThan(80);

    const e = echoKpis(data, Q);
    expect(e.avgResponseHours).toBeGreaterThan(0.5);
    expect(systemTicketRows(data, Q).length).toBeGreaterThan(20);

    const eff = personEfficiency(data, { ...Q, officeId: "O4" });
    expect(eff.length).toBeGreaterThan(20);
  });
});
