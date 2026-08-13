/**
 * 明细按需派生：打开下钻抽屉时才生成最细粒度单据，
 * 且严格受聚合行约束（条数、行数一致）。
 */
import type { AlertHealthFact, CommitDailyFact, MockData, QualitySnapshotFact } from "../types";
import { createRng, pick, randInt, splitTotal } from "./rng";
import { commitBehaviorOf, genDayCommits, type CommitDetail } from "./commitDetail";

/* ---------- Commit 明细 ---------- */

export function deriveCommitDetails(data: MockData, rows: CommitDailyFact[], limit = 500): CommitDetail[] {
  const personById = new Map(data.persons.map((p) => [p.personId, p]));
  const systemById = new Map(data.systems.map((s) => [s.systemId, s]));
  const out: CommitDetail[] = [];
  for (const row of rows) {
    if (out.length >= limit) break;
    const person = personById.get(row.personId);
    const system = systemById.get(row.systemId);
    if (!person || !system) continue;
    const { pLarge, sizeFactor } = commitBehaviorOf(person, system);
    out.push(
      ...genDayCommits({
        date: row.date,
        personId: row.personId,
        systemId: row.systemId,
        role: person.role,
        count: row.commits,
        pLarge,
        sizeFactor,
        reqId: row.reqId,
      }),
    );
  }
  return out.slice(0, limit);
}

/* ---------- 质检问题明细 ---------- */

export interface QualityIssueItem {
  issueId: string;
  systemId: string;
  rule: string;
  type: "Bug" | "漏洞" | "坏味道";
  severity: "阻断" | "严重" | "主要" | "次要";
  file: string;
  line: number;
  introducedAt: string;
  debtMinutes: number;
}

const RULES: Record<QualityIssueItem["type"], string[]> = {
  Bug: ["空指针解引用", "资源未关闭", "条件恒为真", "错误的相等比较", "线程安全问题", "除零风险"],
  漏洞: ["SQL 注入风险", "硬编码凭证", "不安全的随机数", "XML 外部实体注入", "路径遍历风险", "弱加密算法"],
  坏味道: ["方法过长", "圈复杂度过高", "重复代码块", "魔法数字", "过深的嵌套", "未使用的私有方法", "参数过多", "命名不规范"],
};

const FILE_DIRS = ["service", "controller", "dao", "util", "task", "config", "web", "core"];

/** 依据快照的类型/等级边际分布派生问题清单（数量受快照约束，上限 limit） */
export function deriveQualityIssues(snap: QualitySnapshotFact, systemName: string, limit = 500): QualityIssueItem[] {
  const rng = createRng(`issues:${snap.systemId}:${snap.branch}:${snap.weekStart}`);
  const total = snap.bug + snap.vuln + snap.smell;
  const n = Math.min(total, limit);
  if (n <= 0) return [];
  // 类型与等级按边际比例缩放到 n 条（和恒等于 n）
  const typeCounts = scaleCounts([snap.bug, snap.vuln, snap.smell], n);
  const sevCounts = scaleCounts([snap.blocker, snap.critical, snap.major, snap.minor], n);
  const types: QualityIssueItem["type"][] = [];
  (["Bug", "漏洞", "坏味道"] as const).forEach((t, i) => {
    for (let k = 0; k < typeCounts[i]; k++) types.push(t);
  });
  const sevs: QualityIssueItem["severity"][] = [];
  (["阻断", "严重", "主要", "次要"] as const).forEach((s, i) => {
    for (let k = 0; k < sevCounts[i]; k++) sevs.push(s);
  });
  // 打乱等级列（种子化），与类型列配对
  for (let i = sevs.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [sevs[i], sevs[j]] = [sevs[j], sevs[i]];
  }
  const out: QualityIssueItem[] = [];
  for (let i = 0; i < n; i++) {
    const type = types[i];
    out.push({
      issueId: `ISS-${snap.systemId}-${i + 1}`,
      systemId: snap.systemId,
      rule: pick(rng, RULES[type]),
      type,
      severity: sevs[i] ?? "次要",
      file: `${systemName}/src/main/java/${pick(rng, FILE_DIRS)}/${pick(rng, ["Account", "Trade", "Batch", "Report", "Auth", "Pay", "Quota", "File"])}${pick(rng, ["Service", "Controller", "Manager", "Handler", "Util"])}.java`,
      line: randInt(rng, 20, 1200),
      introducedAt: `202${randInt(rng, 5, 6)}-${`${randInt(rng, 1, 12)}`.padStart(2, "0")}-${`${randInt(rng, 1, 28)}`.padStart(2, "0")}`,
      debtMinutes: type === "坏味道" ? randInt(rng, 10, 120) : randInt(rng, 5, 60),
    });
  }
  // 阻断问题排前
  const order = { 阻断: 0, 严重: 1, 主要: 2, 次要: 3 } as const;
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

/** 把各分量等比缩放为总和恒等于 n 的整数 */
function scaleCounts(parts: number[], n: number): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  if (sum <= 0) return parts.map((_, i) => (i === parts.length - 1 ? n : 0));
  const raw = parts.map((p) => Math.floor((p / sum) * n));
  let rest = n - raw.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % raw.length) {
    if (parts[i] > 0) {
      raw[i] += 1;
      rest -= 1;
    }
  }
  return raw;
}

/* ---------- 告警明细 ---------- */

export interface AlertItem {
  alertId: string;
  systemId: string;
  time: string;
  level: "严重" | "重要" | "一般";
  metric: string;
  content: string;
  durationMin: number;
}

const ALERT_METRICS = ["CPU 使用率", "内存使用率", "接口成功率", "接口平均时延", "线程池队列", "磁盘使用率", "GC 停顿", "数据库连接数"];

export function deriveAlerts(rows: AlertHealthFact[], limit = 500): AlertItem[] {
  const out: AlertItem[] = [];
  for (const row of rows) {
    if (out.length >= limit) break;
    const rng = createRng(`alerts:${row.systemId}:${row.date}`);
    const levels: Array<[AlertItem["level"], number]> = [
      ["严重", row.critical],
      ["重要", row.major],
      ["一般", row.minor],
    ];
    for (const [level, cnt] of levels) {
      for (let i = 0; i < cnt; i++) {
        const metric = pick(rng, ALERT_METRICS);
        const th = level === "严重" ? 95 : level === "重要" ? 85 : 75;
        out.push({
          alertId: `AL-${row.systemId}-${row.date}-${level}-${i}`,
          systemId: row.systemId,
          time: `${row.date} ${`${randInt(rng, 0, 23)}`.padStart(2, "0")}:${`${randInt(rng, 0, 59)}`.padStart(2, "0")}`,
          level,
          metric,
          content: `${metric}超过阈值 ${th}%`,
          durationMin: randInt(rng, 2, level === "严重" ? 120 : 45),
        });
      }
    }
  }
  return out.slice(0, limit);
}

/* ---------- 补全事件（个人日明细已是最细粒度，此处提供拆分示例） ---------- */

export function splitDayCompletions(total: number, hours = 8): number[] {
  const rng = createRng(`ai-split:${total}:${hours}`);
  return splitTotal(rng, total, hours);
}
