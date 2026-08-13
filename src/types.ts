/**
 * 领域类型：星型模型的维度与事实定义。
 * 口径详见 docs/superpowers/specs/2026-08-13-dev-effectiveness-dashboard-design.md
 */

/* ---------- 组织维度 ---------- */

export interface Office {
  officeId: string;
  officeName: string;
  /** 能力系数（0.8~1.2）：制造有解释力的处室间差异 */
  capabilityFactor: number;
}

export interface SystemInfo {
  systemId: string;
  systemName: string;
  officeId: string;
  techStack: string;
  criticality: "核心" | "重要" | "一般";
  /** 复杂度系数：影响耗时、缺陷、问题密度 */
  complexityFactor: number;
}

export type PersonRole = "开发" | "运维" | "测试";

export interface Person {
  personId: string;
  name: string;
  officeId: string;
  systemIds: string[];
  role: PersonRole;
  joinDate: string;
  active: boolean;
}

/* ---------- 需求维度 ---------- */

/** 需求环节（顺序即流转顺序，最后一项为终态） */
export const REQ_STAGES = [
  "接收",
  "分析",
  "排期",
  "开发",
  "INT测试",
  "UAT",
  "待上线",
  "已上线",
] as const;
export type ReqStage = (typeof REQ_STAGES)[number];

/** 可完成的环节（终态"已上线"无完成时间） */
export type DoneStage = Exclude<ReqStage, "已上线">;

export interface MainRequirement {
  mainId: string;
  title: string;
  demandDept: string;
  leadOfficeId: string;
  createdAt: string;
  subCount: number;
  doneCount: number;
}

export interface Requirement {
  reqId: string;
  parentId: string;
  title: string;
  /** 需求部门（业务方） */
  demandDept: string;
  /** 开发处室 */
  officeId: string;
  systemId: string;
  ownerId: string;
  priority: "高" | "中" | "低";
  /** 当前环节 */
  stage: ReqStage;
  submittedAt: string;
  /** 进入当前环节日期 */
  stageEnteredAt: string;
  /** 各环节完成日期（完成即进入下一环节） */
  stageDoneAt: Partial<Record<DoneStage, string>>;
  /** 计划 INT 测试完成日期 */
  intPlannedAt: string;
  /** 实际 INT 测试完成日期 */
  intDoneAt?: string;
  releasedAt?: string;
  releaseId?: string;
  projectId?: string;
  iterationId?: string;
  /** 迭代内计划代码合入日期 */
  plannedMergeAt?: string;
  /** 实际合入主干日期 */
  mergedAt?: string;
  /** 有效开发时长（天，剔除搁置空档） */
  devEffortDays: number;
}

export interface Iteration {
  iterationId: string;
  name: string;
  startDate: string;
  endDate: string;
}

export interface Release {
  releaseId: string;
  systemId: string;
  officeId: string;
  releaseDate: string;
  reqIds: string[];
}

/* ---------- 代码库事实 ---------- */

export interface CommitDailyFact {
  date: string;
  personId: string;
  officeId: string;
  systemId: string;
  /** 当日主要关联需求 */
  reqId?: string;
  /** 有效 commit 数（已排除回滚、纯文档） */
  commits: number;
  /** 回滚/无效 commit 数（不计入有效口径） */
  revertCommits: number;
  addBiz: number;
  delBiz: number;
  addTest: number;
  delTest: number;
  addCfg: number;
  delCfg: number;
  /** 净变更 > 阈值（500 行）的 commit 数 */
  largeCommits: number;
}

export interface MrFact {
  mrId: string;
  systemId: string;
  officeId: string;
  reqId?: string;
  authorId: string;
  mergedAt: string;
  sourceBranch: string;
  targetBranch: string;
  compliant: boolean;
  violationType?: string;
}

/* ---------- AI 编程事实 ---------- */

export interface AiUsageFact {
  date: string;
  personId: string;
  officeId: string;
  usedCompletion: boolean;
  usedChat: boolean;
  genCount: number;
  genLines: number;
  genChars: number;
  acceptCount: number;
  acceptLines: number;
  acceptChars: number;
  chats: number;
  commands: number;
  contextRefs: number;
  postChatOps: number;
  /** AI 生成代码行（当日） */
  aiLines: number;
  /** 总新增代码行（当日） */
  newLines: number;
}

/* ---------- 流水线事实 ---------- */

export type PipelineEnv = "测试" | "预发" | "生产";

export interface Pipeline {
  pipelineId: string;
  name: string;
  systemId: string;
  officeId: string;
  env: PipelineEnv;
  category: "构建" | "部署" | "质量检查";
}

export interface PipelineRunFact {
  runId: string;
  pipelineId: string;
  systemId: string;
  officeId: string;
  env: PipelineEnv;
  date: string;
  /** HH:mm */
  time: string;
  success: boolean;
  stageMinutes: { 拉取: number; 构建: number; 测试: number; 部署: number };
  durationMin: number;
  /** 生产回滚发布 */
  isRollback: boolean;
  triggeredBy: string;
  failureCategory?: string;
  /** 失败 → 下一次成功的间隔小时（仅失败记录） */
  fixHours?: number;
}

/* ---------- 代码质检事实 ---------- */

export interface QualitySnapshotFact {
  weekStart: string;
  systemId: string;
  officeId: string;
  branch: "int" | "npd";
  loc: number;
  newLoc: number;
  /** 未解决问题·类型分布（bug+vuln+smell = 等级分布合计） */
  bug: number;
  vuln: number;
  smell: number;
  /** 未解决问题·等级分布 */
  blocker: number;
  critical: number;
  major: number;
  minor: number;
  resolvedInWeek: number;
  newIssuesInWeek: number;
  coverageLine: number;
  coverageBranch: number;
  duplication: number;
  techDebtHours: number;
  gatePassed: boolean;
  hotspots: number;
  hotspotsReviewed: number;
}

/* ---------- 测试事实 ---------- */

export type DefectSeverity = "阻断" | "严重" | "一般" | "轻微";
export type DefectStatus = "新建" | "处理中" | "已解决" | "已关闭" | "重新打开";

export interface DefectFact {
  defectId: string;
  systemId: string;
  officeId: string;
  reqId?: string;
  releaseId?: string;
  title: string;
  severity: DefectSeverity;
  status: DefectStatus;
  source: "INT测试" | "UAT" | "回音壁" | "生产监控";
  createdAt: string;
  resolvedAt?: string;
  assigneeId: string;
}

export interface TestCaseFact {
  caseId: string;
  systemId: string;
  officeId: string;
  priority: "P0" | "P1" | "P2" | "P3";
  automated: boolean;
  createdAt: string;
}

export interface TestRunFact {
  runId: string;
  systemId: string;
  officeId: string;
  date: string;
  executed: number;
  passed: number;
  failed: number;
  durationMin: number;
}

/* ---------- 回音壁事实 ---------- */

export interface TicketFact {
  ticketId: string;
  systemId: string;
  officeId: string;
  title: string;
  category: "功能异常" | "数据问题" | "性能问题" | "使用咨询" | "权限申请";
  /** ISO 日期时间 */
  createdAt: string;
  firstRespondedAt?: string;
  resolvedAt?: string;
  /** 首响时长（小时） */
  responseHours?: number;
  /** 解决时长（小时） */
  resolveHours?: number;
  /** 解决时长 > 10h */
  isTimeout: boolean;
  assigneeId: string;
}

/* ---------- 监控事实 ---------- */

export interface AlertHealthFact {
  date: string;
  systemId: string;
  officeId: string;
  critical: number;
  major: number;
  minor: number;
  /** 健康度评分 0-100 */
  healthScore: number;
}

/* ---------- 数据仓库 ---------- */

export interface MockData {
  offices: Office[];
  systems: SystemInfo[];
  persons: Person[];
  mainReqs: MainRequirement[];
  requirements: Requirement[];
  iterations: Iteration[];
  releases: Release[];
  pipelines: Pipeline[];
  commitDaily: CommitDailyFact[];
  mrs: MrFact[];
  aiUsage: AiUsageFact[];
  pipelineRuns: PipelineRunFact[];
  qualitySnapshots: QualitySnapshotFact[];
  defects: DefectFact[];
  testCases: TestCaseFact[];
  testRuns: TestRunFact[];
  tickets: TicketFact[];
  alertHealth: AlertHealthFact[];
}

/* ---------- 全局筛选与角色 ---------- */

export type Granularity = "day" | "week" | "month";

export interface GlobalFilter {
  start: string;
  end: string;
  granularity: Granularity;
  officeId?: string;
  systemId?: string;
}

export type PersonaKey = "exec" | "office" | "project" | "ic";

export interface Persona {
  key: PersonaKey;
  label: string;
  personName: string;
  description: string;
  officeId?: string;
  personId?: string;
  projectId?: string;
  /** 是否可见他人个人粒度数据 */
  canSeePersonal: boolean;
  /** 默认落点路由 */
  home: string;
}
