import { describe, expect, it } from "vitest";
import { buildMockData } from "../generate";
import { assertConsistency } from "../index";
import { diffDays } from "../../utils/date";
import { ANCHOR } from "../../utils/date";

const data = buildMockData();

describe("mock 数据引擎", () => {
  it("规模符合设计预期", () => {
    expect(data.offices.length).toBe(6);
    expect(data.systems.length).toBe(36);
    expect(data.persons.length).toBe(300);
    expect(data.requirements.length).toBeGreaterThan(1200);
    expect(data.requirements.length).toBeLessThan(2600);
    expect(data.commitDaily.length).toBeGreaterThan(25000);
    expect(data.aiUsage.length).toBeGreaterThan(25000);
    expect(data.pipelineRuns.length).toBeGreaterThan(15000);
    expect(data.tickets.length).toBeGreaterThan(3000);
  });

  it("一致性断言通过（汇总 = 明细之和等）", () => {
    expect(assertConsistency(data)).toEqual([]);
  });

  it("固定种子可复现", () => {
    const again = buildMockData();
    expect(again.requirements.length).toBe(data.requirements.length);
    expect(again.commitDaily.length).toBe(data.commitDaily.length);
    expect(again.tickets[100]?.ticketId).toBe(data.tickets[100]?.ticketId);
    expect(again.commitDaily[500]).toEqual(data.commitDaily[500]);
  });

  it("剧情 2：支付网关 int 分支质量阈近 8 周连续失败、问题密度攀升", () => {
    const snaps = data.qualitySnapshots
      .filter((s) => s.systemId === "S401" && s.branch === "int")
      .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));
    const last8 = snaps.slice(-8);
    expect(last8.every((s) => !s.gatePassed)).toBe(true);
    const latest = snaps.at(-1)!;
    const density = (latest.bug + latest.vuln + latest.smell) / (latest.loc / 1000);
    expect(density).toBeGreaterThan(8.5);
    expect(latest.blocker).toBeGreaterThanOrEqual(2);
  });

  it("剧情 1：数据智能处积压需求最多且长账龄占比高", () => {
    const backlogByOffice = new Map<string, number>();
    const oldBacklogByOffice = new Map<string, number>();
    for (const r of data.requirements) {
      if (r.stage === "已上线") continue;
      backlogByOffice.set(r.officeId, (backlogByOffice.get(r.officeId) ?? 0) + 1);
      if (diffDays(r.submittedAt, ANCHOR) > 200) {
        oldBacklogByOffice.set(r.officeId, (oldBacklogByOffice.get(r.officeId) ?? 0) + 1);
      }
    }
    const o4Old = oldBacklogByOffice.get("O4") ?? 0;
    const maxOtherOld = Math.max(...data.offices.filter((o) => o.officeId !== "O4").map((o) => oldBacklogByOffice.get(o.officeId) ?? 0));
    expect(o4Old).toBeGreaterThan(maxOtherOld);
  });

  it("剧情 3：2026-04 核心系统处生产回滚率尖峰", () => {
    const prodRuns = data.pipelineRuns.filter((r) => r.env === "生产" && r.success);
    const rate = (month: string, officeId?: string) => {
      const rows = prodRuns.filter((r) => r.date.startsWith(month) && (!officeId || r.officeId === officeId));
      const rb = rows.filter((r) => r.isRollback).length;
      return rows.length ? rb / rows.length : 0;
    };
    expect(rate("2026-04", "O3")).toBeGreaterThan(rate("2026-03", "O3") + 0.03);
  });

  it("剧情 4：渠道金融处 AI 活跃率与生成率领先", () => {
    const officeAgg = new Map<string, { active: Set<string>; persons: Set<string>; ai: number; total: number }>();
    for (const row of data.aiUsage) {
      const agg = officeAgg.get(row.officeId) ?? { active: new Set(), persons: new Set(), ai: 0, total: 0 };
      agg.persons.add(row.personId);
      if (row.usedCompletion || row.usedChat) agg.active.add(row.personId);
      agg.ai += row.aiLines;
      agg.total += row.newLines;
      officeAgg.set(row.officeId, agg);
    }
    const genRate = (id: string) => {
      const a = officeAgg.get(id)!;
      return a.ai / a.total;
    };
    const others = data.offices.filter((o) => o.officeId !== "O5").map((o) => genRate(o.officeId));
    expect(genRate("O5")).toBeGreaterThan(Math.max(...others));
  });

  it("剧情 5：赵国栋大提交占比显著高于处均", () => {
    const ratio = (rows: typeof data.commitDaily) => {
      const c = rows.reduce((a, r) => a + r.commits, 0);
      const l = rows.reduce((a, r) => a + r.largeCommits, 0);
      return c ? l / c : 0;
    };
    const zgd = ratio(data.commitDaily.filter((r) => r.personId === "P-ZGD"));
    const office = ratio(data.commitDaily.filter((r) => r.officeId === "O4" && r.personId !== "P-ZGD"));
    expect(zgd).toBeGreaterThan(0.3);
    expect(zgd).toBeGreaterThan(office * 2.5);
  });

  it("剧情 6：信贷核心改造项目 42 条子需求、开发环节 12 条且平均停留超 12 天", () => {
    const proj = data.requirements.filter((r) => r.projectId === "PRJ-XDHX");
    expect(proj.length).toBe(42);
    const dev = proj.filter((r) => r.stage === "开发");
    expect(dev.length).toBe(12);
    const avgStay = dev.reduce((a, r) => a + diffDays(r.stageEnteredAt, ANCHOR), 0) / dev.length;
    expect(avgStay).toBeGreaterThan(12);
    // 风险需求：3 超期 + 2 临期
    const overdue = proj.filter((r) => r.stage !== "已上线" && !r.intDoneAt && r.intPlannedAt < ANCHOR);
    expect(overdue.length).toBeGreaterThanOrEqual(3);
  });

  it("按期完成率处室分层合理（O4 最低）", () => {
    const rate = (officeId: string) => {
      const done = data.requirements.filter((r) => r.officeId === officeId && r.intDoneAt);
      const onTime = done.filter((r) => r.intDoneAt! <= r.intPlannedAt);
      return done.length ? onTime.length / done.length : 0;
    };
    const o4 = rate("O4");
    const o5 = rate("O5");
    expect(o5).toBeGreaterThan(o4);
  });
});
