/**
 * 数据入口：单例缓存 + 开发模式一致性断言。
 */
import type { MockData } from "../types";
import { buildMockData } from "./generate";
import { deriveCommitDetails } from "./derive";

let cache: MockData | null = null;

export function getMockData(): MockData {
  if (!cache) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    cache = buildMockData();
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (typeof import.meta !== "undefined" && import.meta.env?.DEV) {
      // eslint-disable-next-line no-console
      console.info(
        `[mock] 数据生成完成：${Math.round(t1 - t0)}ms`,
        {
          需求: cache.requirements.length,
          提交日行: cache.commitDaily.length,
          AI日行: cache.aiUsage.length,
          流水线执行: cache.pipelineRuns.length,
          质检快照: cache.qualitySnapshots.length,
          缺陷: cache.defects.length,
          用例: cache.testCases.length,
          工单: cache.tickets.length,
          告警日行: cache.alertHealth.length,
          MR: cache.mrs.length,
        },
      );
      const problems = assertConsistency(cache);
      if (problems.length) {
        // eslint-disable-next-line no-console
        console.error("[mock] 一致性断言失败：", problems);
      }
    }
  }
  return cache;
}

/** 恒等式断言：返回问题列表（空即通过） */
export function assertConsistency(data: MockData): string[] {
  const problems: string[] = [];

  // 1) Commit 聚合行 = 明细之和（抽样 60 行）
  const sample = data.commitDaily.filter((_, i) => i % Math.max(1, Math.floor(data.commitDaily.length / 60)) === 0).slice(0, 60);
  for (const row of sample) {
    const details = deriveCommitDetails(data, [row], 10000);
    const sum = details.reduce(
      (a, d) => ({
        addBiz: a.addBiz + d.addBiz,
        delBiz: a.delBiz + d.delBiz,
        addTest: a.addTest + d.addTest,
        delTest: a.delTest + d.delTest,
        addCfg: a.addCfg + d.addCfg,
        delCfg: a.delCfg + d.delCfg,
        large: a.large + (d.isLarge ? 1 : 0),
      }),
      { addBiz: 0, delBiz: 0, addTest: 0, delTest: 0, addCfg: 0, delCfg: 0, large: 0 },
    );
    if (
      details.length !== row.commits ||
      sum.addBiz !== row.addBiz ||
      sum.delBiz !== row.delBiz ||
      sum.addTest !== row.addTest ||
      sum.delTest !== row.delTest ||
      sum.addCfg !== row.addCfg ||
      sum.delCfg !== row.delCfg ||
      sum.large !== row.largeCommits
    ) {
      problems.push(`commit 明细与聚合不一致：${row.personId} ${row.systemId} ${row.date}`);
    }
  }

  // 2) 质检快照：类型边际 = 等级边际
  for (const s of data.qualitySnapshots) {
    if (s.bug + s.vuln + s.smell !== s.blocker + s.critical + s.major + s.minor) {
      problems.push(`质检快照边际不一致：${s.systemId} ${s.branch} ${s.weekStart}`);
      break;
    }
  }

  // 3) 需求：Σ处室已上线 = 全部已上线
  const released = data.requirements.filter((r) => r.stage === "已上线").length;
  const byOffice = data.offices.reduce((a, o) => a + data.requirements.filter((r) => r.officeId === o.officeId && r.stage === "已上线").length, 0);
  if (released !== byOffice) problems.push("需求上线数按处室分组求和与总数不一致");

  // 4) 主需求 doneCount ≤ subCount
  for (const m of data.mainReqs) {
    if (m.doneCount > m.subCount) {
      problems.push(`主需求完成数超过规模：${m.mainId}`);
      break;
    }
  }

  return problems;
}
