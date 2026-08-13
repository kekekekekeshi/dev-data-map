/**
 * 组织目录与常量：6 处室 / 36 系统 / 需求部门 / 固定身份 / 阈值 / 剧情参数。
 */
import type { Office, Persona, SystemInfo } from "../types";

/* ---------- 阈值（口径常量） ---------- */
export const LARGE_COMMIT_LINES = 500;
export const TICKET_TIMEOUT_HOURS = 10;
export const ISSUE_PER_KLOC_TARGET = 5;
export const ON_TIME_RATE_TARGET = 85;
export const ROLLBACK_RATE_TARGET = 2;
export const DEFECT_PER_RELEASED_TARGET = 0.5;
export const CODEGEN_RATE_TARGET = 30;
/** 上线后缺陷归因窗口（天） */
export const DEFECT_WINDOW_DAYS = 14;

/* ---------- 需求部门（业务方） ---------- */
export const DEMAND_DEPTS = [
  "公司金融部",
  "零售银行部",
  "风险管理部",
  "运营管理部",
  "计划财务部",
  "合规内控部",
  "金融市场部",
  "网络金融部",
] as const;

/* ---------- 处室 ----------
 * capabilityFactor > 1 表示交付能力强（耗时短、质量好）。
 * 数据智能处 0.85：剧情 1（积压恶化）；渠道金融处 1.10：剧情 4（AI 标杆）。
 */
export const OFFICES: Office[] = [
  { officeId: "O1", officeName: "应用一处", capabilityFactor: 1.05 },
  { officeId: "O2", officeName: "应用二处", capabilityFactor: 1.0 },
  { officeId: "O3", officeName: "核心系统处", capabilityFactor: 0.95 },
  { officeId: "O4", officeName: "数据智能处", capabilityFactor: 0.85 },
  { officeId: "O5", officeName: "渠道金融处", capabilityFactor: 1.1 },
  { officeId: "O6", officeName: "平台架构处", capabilityFactor: 1.05 },
];

const SYS = (
  systemId: string,
  systemName: string,
  officeId: string,
  techStack: string,
  criticality: SystemInfo["criticality"],
  complexityFactor: number,
): SystemInfo => ({ systemId, systemName, officeId, techStack, criticality, complexityFactor });

export const SYSTEMS: SystemInfo[] = [
  // 应用一处（对公/信贷）
  SYS("S101", "信贷核心", "O1", "Java", "核心", 1.3),
  SYS("S102", "对公信贷管理", "O1", "Java", "重要", 1.1),
  SYS("S103", "押品管理", "O1", "Java", "一般", 0.9),
  SYS("S104", "供应链金融", "O1", "Java", "重要", 1.0),
  SYS("S105", "票据系统", "O1", "Java", "重要", 1.0),
  SYS("S106", "国际结算", "O1", "Java", "一般", 0.95),
  // 应用二处（零售）
  SYS("S201", "手机银行", "O2", "Java/前端", "核心", 1.25),
  SYS("S202", "网上银行", "O2", "Java/前端", "重要", 1.05),
  SYS("S203", "信用卡核心", "O2", "Java", "核心", 1.2),
  SYS("S204", "消费信贷", "O2", "Java", "重要", 1.0),
  SYS("S205", "借记卡系统", "O2", "Java", "一般", 0.9),
  SYS("S206", "客服平台", "O2", "Java/前端", "一般", 0.85),
  // 核心系统处
  SYS("S301", "核心账务", "O3", "COBOL/Java", "核心", 1.4),
  SYS("S302", "总账系统", "O3", "Java", "核心", 1.15),
  SYS("S303", "支付清算", "O3", "Java", "核心", 1.25),
  SYS("S304", "现金管理", "O3", "Java", "重要", 1.0),
  SYS("S305", "存款系统", "O3", "Java", "核心", 1.2),
  SYS("S306", "柜面系统", "O3", "Java/前端", "重要", 1.05),
  // 数据智能处（剧情 1/2/5 载体）
  SYS("S401", "支付网关", "O4", "Java", "核心", 1.3),
  SYS("S402", "报表平台", "O4", "Java/大数据", "重要", 1.1),
  SYS("S403", "客户数据平台", "O4", "大数据", "重要", 1.1),
  SYS("S404", "数据中台", "O4", "大数据", "核心", 1.2),
  SYS("S405", "指标服务", "O4", "Java", "一般", 0.9),
  SYS("S406", "数据交换平台", "O4", "Java", "一般", 0.95),
  // 渠道金融处（剧情 4：AI 标杆）
  SYS("S501", "开放银行", "O5", "Java", "重要", 1.05),
  SYS("S502", "渠道网关", "O5", "Go/Java", "核心", 1.1),
  SYS("S503", "聚合支付", "O5", "Java", "重要", 1.0),
  SYS("S504", "电子渠道门户", "O5", "前端/Java", "一般", 0.85),
  SYS("S505", "小程序平台", "O5", "前端", "一般", 0.8),
  SYS("S506", "营销平台", "O5", "Java/前端", "一般", 0.9),
  // 平台架构处
  SYS("S601", "微服务框架", "O6", "Java", "重要", 1.0),
  SYS("S602", "DevOps 平台", "O6", "Go/前端", "重要", 1.0),
  SYS("S603", "消息中间件", "O6", "Java", "核心", 1.1),
  SYS("S604", "分布式缓存", "O6", "Go", "重要", 0.95),
  SYS("S605", "统一认证", "O6", "Java", "核心", 1.0),
  SYS("S606", "容器云平台", "O6", "Go", "重要", 1.05),
];

/* ---------- 固定身份与项目（剧情锚点） ---------- */

/** 项目负责人 persona 的项目：跨 3 系统（信贷核心/对公信贷管理/核心账务） */
export const PROJECT_XDHX = {
  projectId: "PRJ-XDHX",
  name: "信贷核心改造",
  systemIds: ["S101", "S102", "S301"],
  /** 目标子需求数（剧情 6：开发环节堆积） */
  subReqCount: 42,
};

/** 固定人员（personId 在生成器中保证存在） */
export const FIXED_PERSONS = {
  /** 项目负责人：李明（应用一处） */
  projectOwner: { personId: "P-LM", name: "李明", officeId: "O1", systemIds: ["S101", "S102"] },
  /** 一线 persona：王小坤（数据智能处·支付网关，开发） */
  ic: { personId: "P-WXK", name: "王小坤", officeId: "O4", systemIds: ["S401"] },
  /** 剧情 5：大提交习惯（数据智能处·数据中台） */
  bigCommitter: { personId: "P-ZGD", name: "赵国栋", officeId: "O4", systemIds: ["S404"] },
} as const;

export const PERSONAS: Persona[] = [
  {
    key: "exec",
    label: "分管总 / 部门长",
    personName: "部门长",
    description: "全部门横向对比，看结果与趋势",
    canSeePersonal: true,
    home: "/exec",
  },
  {
    key: "office",
    label: "处经理",
    personName: "张处长 · 数据智能处",
    description: "本处室过程管理与人员辅导",
    officeId: "O4",
    canSeePersonal: true,
    home: "/office",
  },
  {
    key: "project",
    label: "项目负责人",
    personName: "李明 · 信贷核心改造",
    description: "端到端流动与交付风险",
    projectId: PROJECT_XDHX.projectId,
    personId: FIXED_PERSONS.projectOwner.personId,
    canSeePersonal: false,
    home: "/project",
  },
  {
    key: "ic",
    label: "开发 / 运维一线",
    personName: "王小坤 · 支付网关",
    description: "本人与所属系统，待办优先",
    officeId: FIXED_PERSONS.ic.officeId,
    personId: FIXED_PERSONS.ic.personId,
    canSeePersonal: false,
    home: "/me",
  },
];

/* ---------- 剧情参数 ---------- */
export const SCENARIO = {
  /** 剧情 1：数据智能处积压恶化 —— 长账龄需求额外注入量（按月递增） */
  backlogOfficeId: "O4",
  /** 剧情 2：支付网关质量劣化 */
  qualityBadSystemId: "S401",
  /** 剧情 3：生产回滚率尖峰月份 */
  rollbackSpikeMonth: "2026-04",
  rollbackSpikeOfficeId: "O3",
  /** 剧情 4：AI 标杆处室 */
  aiStarOfficeId: "O5",
  /** 剧情 6：信贷核心项目开发环节堆积 */
  wipProjectId: PROJECT_XDHX.projectId,
} as const;

/* ---------- 姓名池（生成人员用） ---------- */
export const SURNAMES = [
  "王", "李", "张", "刘", "陈", "杨", "赵", "黄", "周", "吴",
  "徐", "孙", "胡", "朱", "高", "林", "何", "郭", "马", "罗",
  "梁", "宋", "郑", "谢", "韩", "唐", "冯", "于", "董", "萧",
  "程", "曹", "袁", "邓", "许", "傅", "沈", "曾", "彭", "吕",
];

export const GIVEN_NAMES = [
  "伟", "芳", "娜", "敏", "静", "磊", "军", "洋", "勇", "艳",
  "杰", "娟", "涛", "明", "超", "秀兰", "霞", "平", "刚", "桂英",
  "文博", "晓东", "雪梅", "建华", "俊杰", "婷婷", "志强", "海燕", "国庆", "小红",
  "丹", "鹏", "宇", "浩然", "子轩", "欣怡", "佳琪", "雨欣", "浩宇", "思远",
  "锦程", "若曦", "泽宇", "沐宸", "一诺", "语桐", "承泽", "书瑶", "梓豪", "云舒",
];
