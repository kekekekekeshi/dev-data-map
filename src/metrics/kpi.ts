/**
 * KPI 注册表：口径唯一真源。
 * KPI 卡、红黄绿灯、数据来源标注均取自此处；source 为未来真实接入预留。
 */

export type KpiUnit = "%" | "count" | "hours" | "days" | "lines" | "score" | "perReq" | "minutes";
export type KpiDirection = "higher" | "lower";
export type KpiStatus = "good" | "warn" | "bad";

export interface KpiSpec {
  id: string;
  name: string;
  module: string;
  unit: KpiUnit;
  direction: KpiDirection;
  target?: number;
  source: string;
  description: string;
}

const spec = (
  id: string,
  name: string,
  module: string,
  unit: KpiUnit,
  direction: KpiDirection,
  source: string,
  description: string,
  target?: number,
): KpiSpec => ({ id, name, module, unit, direction, target, source, description });

export const KPI_SPECS: Record<string, KpiSpec> = Object.fromEntries(
  [
    spec("req.onTimeRate", "需求按期完成率", "requirement", "%", "higher", "研发平台", "按计划完成 INT 测试需求数 ÷ 当期计划完成 INT 测试需求总数", 85),
    spec("req.defectRate", "上线需求缺陷率", "requirement", "perReq", "lower", "回音壁", "上线后 14 天内有效缺陷数 ÷ 当期上线需求总数", 0.5),
    spec("req.backlog", "积压需求总数", "requirement", "count", "lower", "研发平台", "未上线子需求总量（按未处理时间分段）"),
    spec("req.leadDays", "需求平均处理周期", "requirement", "days", "lower", "研发平台", "已完成需求从提出到上线的平均时长"),
    spec("ai.activeRate", "AI 活跃率", "ai", "%", "higher", "CodeBuddy", "使用过 AI 功能的去重用户 ÷ 在职人数", 60),
    spec("ai.acceptRate", "补全采纳率", "ai", "%", "higher", "CodeBuddy", "补全采纳数 ÷ 补全生成数（加权）", 30),
    spec("ai.genRate", "代码生成率", "ai", "%", "higher", "CodeBuddy", "AI 生成代码量 ÷ 总新增代码量（加权）", 30),
    spec("repo.activeDevs", "有效活跃开发人数", "repo", "count", "higher", "代码仓库", "周期内 ≥1 条有效 Commit 的去重人工账号"),
    spec("repo.largeRate", "大提交占比", "repo", "%", "lower", "代码仓库", "净变更 >500 行的 Commit 占有效 Commit 比例", 10),
    spec("repo.iterationRate", "迭代代码交付达成率", "repo", "%", "higher", "代码仓库+研发平台", "按时合入主干需求数 ÷ 迭代规划有效需求总数", 80),
    spec("repo.branchCompliance", "分支使用合规率", "repo", "%", "higher", "代码仓库", "符合 Feature 分支规范合并的 MR 比例", 90),
    spec("pipe.successRate", "流水线成功率", "pipeline", "%", "higher", "流水线", "成功执行 ÷ 有效执行总数", 90),
    spec("pipe.rollbackRate", "生产发布回滚率", "pipeline", "%", "lower", "流水线", "生产主动回滚次数 ÷ 生产总发布次数", 2),
    spec("pipe.avgBuild", "构建平均耗时", "pipeline", "minutes", "lower", "流水线", "成功流水线有效构建时长均值"),
    spec("pipe.fixHours", "失败修复时长", "pipeline", "hours", "lower", "流水线", "同一流水线失败到修复成功的间隔均值", 8),
    spec("quality.issuePerKloc", "千行代码问题率", "quality", "count", "lower", "代码扫描平台", "未解决问题总数 ÷（有效代码行数/1000）", 5),
    spec("quality.fixRate", "问题修复率", "quality", "%", "higher", "代码扫描平台", "窗口内已修复问题数 ÷ 问题总数", 60),
    spec("quality.coverage", "代码覆盖率", "quality", "%", "higher", "代码扫描平台", "单元测试行覆盖率（按代码行加权）", 50),
    spec("quality.duplication", "代码重复率", "quality", "%", "lower", "代码扫描平台", "重复代码块占比（按代码行加权）", 8),
    spec("quality.debtRatio", "技术债务比率", "quality", "%", "lower", "代码扫描平台", "修复坏味道预估时间 ÷ 代码规模开发成本", 3),
    spec("test.resolveRate", "缺陷解决率", "testing", "%", "higher", "测试平台", "已解决缺陷 ÷ 缺陷总数", 85),
    spec("test.passRate", "用例通过率", "testing", "%", "higher", "测试平台", "成功执行用例数 ÷ 总执行用例数", 92),
    spec("echo.responseHours", "平均响应时效", "echo", "hours", "lower", "回音壁", "Σ(首次响应-创建) ÷ 已响应工单总数", 4),
    spec("echo.timeoutRate", "工单超时占比", "echo", "%", "lower", "回音壁", "解决时长超 10 小时的工单占比", 10),
    spec("monitor.health", "系统健康度", "monitor", "score", "higher", "监控平台", "运维综合算法评估的健康度评分", 85),
  ].map((s) => [s.id, s]),
);

/** 红黄绿判定：good 达标 / warn 接近（7% 容差带）/ bad 偏离 */
export function statusOf(specId: string, value: number | null | undefined): KpiStatus | undefined {
  const s = KPI_SPECS[specId];
  if (!s || s.target === undefined || value === null || value === undefined) return undefined;
  const t = s.target;
  if (s.direction === "higher") {
    if (value >= t) return "good";
    if (value >= t * 0.93) return "warn";
    return "bad";
  }
  if (value <= t) return "good";
  if (value <= t * 1.15) return "warn";
  return "bad";
}
