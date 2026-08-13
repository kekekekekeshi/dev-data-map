/**
 * 下钻清单构造器：统一各类明细的列定义与格式，
 * 保证"任何红灯指标 3 次点击内到达带负责人的明细清单"。
 */
import type {
  DefectFact,
  MockData,
  MrFact,
  PipelineRunFact,
  Requirement,
  TicketFact,
  AiUsageFact,
  CommitDailyFact,
} from "../types";
import type { DrillState } from "../store/app";
import { ANCHOR, diffDays } from "../utils/date";
import { deriveCommitDetails, deriveQualityIssues, deriveAlerts, type AlertItem } from "../mock/derive";
import type { QualitySnapshotFact, AlertHealthFact } from "../types";
import { SeverityTag } from "./common";
import { Tag } from "antd";

function personName(data: MockData, id: string): string {
  return data.persons.find((p) => p.personId === id)?.name ?? id;
}
function systemName(data: MockData, id: string): string {
  return data.systems.find((s) => s.systemId === id)?.systemName ?? id;
}
function officeName(data: MockData, id: string): string {
  return data.offices.find((o) => o.officeId === id)?.officeName ?? id;
}

/* ---------- 需求清单 ---------- */

export function reqDrill(data: MockData, title: string, reqs: Requirement[], subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "reqId", title: "需求号", width: 100 },
      { key: "title", title: "需求名称", width: 230 },
      { key: "demandDept", title: "需求部门", width: 100 },
      { key: "office", title: "开发处室", width: 100 },
      { key: "system", title: "所属系统", width: 110 },
      { key: "stage", title: "当前环节", width: 90, render: (v) => <Tag>{String(v)}</Tag> },
      { key: "stayDays", title: "环节停留(天)", width: 105 },
      { key: "intPlannedAt", title: "计划 INT 完成", width: 110 },
      { key: "intDoneAt", title: "实际 INT 完成", width: 110 },
      { key: "overdueDays", title: "逾期(天)", width: 90, render: (v) => (v === null || v === undefined ? "—" : <span style={{ color: (v as number) > 0 ? "#e5484d" : "#22a06b" }}>{String(v)}</span>) },
      { key: "owner", title: "负责人", width: 84 },
    ],
    rows: reqs.map((r) => ({
      reqId: r.reqId,
      title: r.title,
      demandDept: r.demandDept,
      office: officeName(data, r.officeId),
      system: systemName(data, r.systemId),
      stage: r.stage,
      stayDays: r.stage === "已上线" ? null : diffDays(r.stageEnteredAt, ANCHOR),
      intPlannedAt: r.intPlannedAt,
      intDoneAt: r.intDoneAt ?? "",
      overdueDays: r.intDoneAt
        ? Math.max(0, diffDays(r.intPlannedAt, r.intDoneAt))
        : r.intPlannedAt < ANCHOR
          ? diffDays(r.intPlannedAt, ANCHOR)
          : 0,
      owner: personName(data, r.ownerId),
    })),
  };
}

/** 积压清单（账龄口径） */
export function backlogDrill(data: MockData, title: string, reqs: Requirement[], subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "reqId", title: "需求号", width: 100 },
      { key: "title", title: "需求名称", width: 240 },
      { key: "system", title: "所属系统", width: 110 },
      { key: "submittedAt", title: "提出日期", width: 100 },
      { key: "ageDays", title: "未处理(天)", width: 95, render: (v) => <span style={{ color: (v as number) > 200 ? "#e5484d" : (v as number) > 120 ? "#f5a623" : undefined }}>{String(v)}</span> },
      { key: "stage", title: "当前环节", width: 90, render: (v) => <Tag>{String(v)}</Tag> },
      { key: "stayDays", title: "环节停留(天)", width: 105 },
      { key: "owner", title: "负责人", width: 84 },
    ],
    rows: reqs.map((r) => ({
      reqId: r.reqId,
      title: r.title,
      system: systemName(data, r.systemId),
      submittedAt: r.submittedAt,
      ageDays: diffDays(r.submittedAt, ANCHOR),
      stage: r.stage,
      stayDays: diffDays(r.stageEnteredAt, ANCHOR),
      owner: personName(data, r.ownerId),
    })),
  };
}

/* ---------- 缺陷清单 ---------- */

export function defectDrill(data: MockData, title: string, defects: DefectFact[], subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "defectId", title: "缺陷号", width: 100 },
      { key: "title", title: "标题", width: 180 },
      { key: "system", title: "系统", width: 110 },
      { key: "severity", title: "严重度", width: 84, render: (v) => <SeverityTag severity={String(v)} /> },
      { key: "status", title: "状态", width: 84 },
      { key: "source", title: "来源", width: 90 },
      { key: "reqId", title: "关联需求", width: 100 },
      { key: "createdAt", title: "创建日期", width: 100 },
      { key: "resolvedAt", title: "解决日期", width: 100 },
      { key: "assignee", title: "处理人", width: 84 },
    ],
    rows: defects.map((d) => ({
      defectId: d.defectId,
      title: d.title,
      system: systemName(data, d.systemId),
      severity: d.severity,
      status: d.status,
      source: d.source,
      reqId: d.reqId ?? "",
      createdAt: d.createdAt,
      resolvedAt: d.resolvedAt ?? "",
      assignee: personName(data, d.assigneeId),
    })),
  };
}

/* ---------- 工单清单 ---------- */

export function ticketDrill(data: MockData, title: string, tickets: TicketFact[], subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "ticketId", title: "工单号", width: 96 },
      { key: "title", title: "标题", width: 190 },
      { key: "system", title: "系统", width: 110 },
      { key: "category", title: "分类", width: 90 },
      { key: "createdAt", title: "创建时间", width: 130 },
      { key: "responseHours", title: "首响(h)", width: 80 },
      { key: "resolveHours", title: "解决(h)", width: 80 },
      { key: "timeout", title: "是否超时", width: 88, render: (v) => (v ? <Tag color="error">超时</Tag> : <Tag color="success">正常</Tag>) },
      { key: "assignee", title: "处理人", width: 84 },
    ],
    rows: tickets.map((t) => ({
      ticketId: t.ticketId,
      title: t.title,
      system: systemName(data, t.systemId),
      category: t.category,
      createdAt: t.createdAt,
      responseHours: t.responseHours ?? null,
      resolveHours: t.resolveHours ?? null,
      timeout: t.isTimeout,
      assignee: personName(data, t.assigneeId),
    })),
  };
}

/* ---------- Commit 明细（按需派生） ---------- */

export function commitDrill(data: MockData, title: string, rows: CommitDailyFact[], subtitle?: string, onlyLarge = false): DrillState {
  const details = deriveCommitDetails(data, rows, 2000).filter((d) => !onlyLarge || d.isLarge);
  return {
    title,
    subtitle: subtitle ?? "明细由聚合行按需派生，条数与行数与聚合严格一致",
    columns: [
      { key: "hash", title: "Commit", width: 90 },
      { key: "time", title: "时间", width: 130 },
      { key: "person", title: "提交人", width: 84 },
      { key: "system", title: "系统", width: 110 },
      { key: "reqId", title: "关联需求", width: 100 },
      { key: "branch", title: "分支", width: 150 },
      { key: "net", title: "净变更(行)", width: 95, render: (v, row) => <span style={{ color: row.isLarge ? "#e5484d" : undefined, fontWeight: row.isLarge ? 600 : 400 }}>{String(v)}</span> },
      { key: "addBiz", title: "业务+", width: 70 },
      { key: "addTest", title: "测试+", width: 70 },
      { key: "addCfg", title: "配置+", width: 70 },
    ],
    rows: details.map((d) => ({
      hash: d.hash,
      time: d.time,
      person: personName(data, d.personId),
      system: systemName(data, d.systemId),
      reqId: d.reqId ?? "",
      branch: d.branch,
      net: d.net,
      isLarge: d.isLarge,
      addBiz: d.addBiz,
      addTest: d.addTest,
      addCfg: d.addCfg,
    })),
  };
}

/* ---------- 流水线执行记录 ---------- */

export function runDrill(data: MockData, title: string, runs: PipelineRunFact[], subtitle?: string): DrillState {
  const nameOf = new Map(data.pipelines.map((p) => [p.pipelineId, p.name]));
  return {
    title,
    subtitle,
    columns: [
      { key: "runId", title: "执行 ID", width: 110 },
      { key: "pipeline", title: "流水线", width: 190 },
      { key: "env", title: "环境", width: 66 },
      { key: "time", title: "触发时间", width: 130 },
      { key: "result", title: "结果", width: 76, render: (v) => (v ? <Tag color="success">成功</Tag> : <Tag color="error">失败</Tag>) },
      { key: "s1", title: "拉取(min)", width: 86 },
      { key: "s2", title: "构建(min)", width: 86 },
      { key: "s3", title: "测试(min)", width: 86 },
      { key: "s4", title: "部署(min)", width: 86 },
      { key: "durationMin", title: "总耗时(min)", width: 96 },
      { key: "failureCategory", title: "失败原因", width: 110 },
      { key: "fixHours", title: "修复间隔(h)", width: 96 },
      { key: "rollback", title: "回滚", width: 66, render: (v) => (v ? <Tag color="error">回滚</Tag> : "") },
      { key: "trigger", title: "触发人", width: 84 },
    ],
    rows: runs.map((r) => ({
      runId: r.runId,
      pipeline: nameOf.get(r.pipelineId) ?? r.pipelineId,
      env: r.env,
      time: `${r.date} ${r.time}`,
      result: r.success,
      s1: r.stageMinutes.拉取,
      s2: r.stageMinutes.构建,
      s3: r.stageMinutes.测试,
      s4: r.stageMinutes.部署,
      durationMin: r.durationMin,
      failureCategory: r.failureCategory ?? "",
      fixHours: r.fixHours ?? null,
      rollback: r.isRollback,
      trigger: personName(data, r.triggeredBy),
    })),
  };
}

/* ---------- MR 清单 ---------- */

export function mrDrill(data: MockData, title: string, mrs: MrFact[], subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "mrId", title: "MR", width: 100 },
      { key: "system", title: "系统", width: 110 },
      { key: "reqId", title: "关联需求", width: 100 },
      { key: "sourceBranch", title: "源分支", width: 160 },
      { key: "targetBranch", title: "目标分支", width: 90 },
      { key: "compliant", title: "合规", width: 76, render: (v) => (v ? <Tag color="success">合规</Tag> : <Tag color="error">违规</Tag>) },
      { key: "violationType", title: "违规类型", width: 140 },
      { key: "mergedAt", title: "合入日期", width: 100 },
      { key: "author", title: "提交人", width: 84 },
    ],
    rows: mrs.map((m) => ({
      mrId: m.mrId,
      system: systemName(data, m.systemId),
      reqId: m.reqId ?? "",
      sourceBranch: m.sourceBranch,
      targetBranch: m.targetBranch,
      compliant: m.compliant,
      violationType: m.violationType ?? "",
      mergedAt: m.mergedAt,
      author: personName(data, m.authorId),
    })),
  };
}

/* ---------- 质检问题清单（按需派生） ---------- */

export function issueDrill(data: MockData, title: string, snap: QualitySnapshotFact, subtitle?: string): DrillState {
  const items = deriveQualityIssues(snap, systemName(data, snap.systemId));
  return {
    title,
    subtitle: subtitle ?? `快照周：${snap.weekStart} · 分支：${snap.branch} · 未解决问题共 ${snap.bug + snap.vuln + snap.smell} 条`,
    columns: [
      { key: "issueId", title: "问题 ID", width: 110 },
      { key: "rule", title: "规则", width: 150 },
      { key: "type", title: "类型", width: 80 },
      { key: "severity", title: "严重度", width: 84, render: (v) => <SeverityTag severity={String(v)} /> },
      { key: "file", title: "文件", width: 300 },
      { key: "line", title: "行号", width: 70 },
      { key: "introducedAt", title: "引入时间", width: 100 },
      { key: "debtMinutes", title: "预估修复(min)", width: 110 },
    ],
    rows: items.map((i) => ({ ...i })),
  };
}

/* ---------- 告警明细（按需派生） ---------- */

export function alertDrill(data: MockData, title: string, rows: AlertHealthFact[], subtitle?: string): DrillState {
  const items: AlertItem[] = deriveAlerts(rows);
  return {
    title,
    subtitle,
    columns: [
      { key: "time", title: "时间", width: 130 },
      { key: "system", title: "系统", width: 110 },
      { key: "level", title: "级别", width: 76, render: (v) => <SeverityTag severity={v === "严重" ? "阻断" : v === "重要" ? "严重" : "一般"} /> },
      { key: "metric", title: "监控项", width: 120 },
      { key: "content", title: "内容", width: 200 },
      { key: "durationMin", title: "持续(min)", width: 90 },
    ],
    rows: items.map((a) => ({
      time: a.time,
      system: systemName(data, a.systemId),
      level: a.level,
      metric: a.metric,
      content: a.content,
      durationMin: a.durationMin,
    })),
  };
}

/* ---------- 测试用例清单 ---------- */

export function caseDrill(data: MockData, title: string, cases: Array<{ caseId: string; systemId: string; priority: string; automated: boolean; createdAt: string }>, subtitle?: string): DrillState {
  return {
    title,
    subtitle,
    columns: [
      { key: "caseId", title: "用例编号", width: 110 },
      { key: "system", title: "系统", width: 120 },
      { key: "priority", title: "优先级", width: 80, render: (v) => <Tag color={v === "P0" ? "error" : v === "P1" ? "warning" : "default"}>{String(v)}</Tag> },
      { key: "automated", title: "自动化", width: 80, render: (v) => (v ? <Tag color="blue">自动化</Tag> : "手工") },
      { key: "createdAt", title: "创建日期", width: 100 },
    ],
    rows: cases.map((c) => ({
      caseId: c.caseId,
      system: systemName(data, c.systemId),
      priority: c.priority,
      automated: c.automated,
      createdAt: c.createdAt,
    })),
  };
}

/* ---------- AI 日明细 ---------- */

export function aiDailyDrill(data: MockData, title: string, rows: AiUsageFact[], subtitle?: string): DrillState {
  return {
    title,
    subtitle: subtitle ?? "个人 × 日已是最细粒度",
    columns: [
      { key: "date", title: "日期", width: 100 },
      { key: "person", title: "人员", width: 84 },
      { key: "genCount", title: "生成(次)", width: 84 },
      { key: "acceptCount", title: "采纳(次)", width: 84 },
      { key: "acceptRate", title: "采纳率", width: 84, render: (v) => (v === null ? "—" : `${v}%`) },
      { key: "genLines", title: "生成(行)", width: 84 },
      { key: "acceptLines", title: "采纳(行)", width: 84 },
      { key: "chats", title: "对话", width: 70 },
      { key: "commands", title: "指令", width: 70 },
      { key: "contextRefs", title: "上下文", width: 76 },
      { key: "aiLines", title: "AI 生成行", width: 90 },
      { key: "newLines", title: "总新增行", width: 90 },
    ],
    rows: rows.map((r) => ({
      date: r.date,
      person: personName(data, r.personId),
      genCount: r.genCount,
      acceptCount: r.acceptCount,
      acceptRate: r.genCount ? Math.round((r.acceptCount / r.genCount) * 1000) / 10 : null,
      genLines: r.genLines,
      acceptLines: r.acceptLines,
      chats: r.chats,
      commands: r.commands,
      contextRefs: r.contextRefs,
      aiLines: r.aiLines,
      newLines: r.newLines,
    })),
  };
}
