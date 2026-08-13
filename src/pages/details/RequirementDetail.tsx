/** 需求 360：环节时间线 + 关联 Commit / 流水线 / 缺陷 / 工单 */
import { useMemo } from "react";
import { Button, Descriptions, Result, Table, Tabs, Tag } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { getMockData } from "../../mock";
import { REQ_STAGES, type DoneStage } from "../../types";
import { ANCHOR, addDays, diffDays } from "../../utils/date";
import { deriveCommitDetails } from "../../mock/derive";
import { stageDuration } from "../../metrics/requirement";
import { SeverityTag } from "../../components/common";
import { fmtInt } from "../../utils/format";

export function RequirementDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = getMockData();
  const req = data.requirements.find((r) => r.reqId === id);

  const commits = useMemo(() => {
    if (!req) return [];
    const rows = data.commitDaily.filter((c) => c.reqId === req.reqId);
    return deriveCommitDetails(data, rows, 300);
  }, [data, req]);

  const runs = useMemo(() => {
    if (!req) return [];
    const devStart = req.stageDoneAt["排期"] ?? req.submittedAt;
    const devEnd = req.releasedAt ?? ANCHOR;
    return data.pipelineRuns.filter((r) => r.systemId === req.systemId && r.date >= devStart && r.date <= devEnd).slice(-60).reverse();
  }, [data, req]);

  const defects = useMemo(() => (req ? data.defects.filter((d) => d.reqId === req.reqId) : []), [data, req]);
  const tickets = useMemo(() => {
    if (!req?.releasedAt) return [];
    const until = addDays(req.releasedAt, 14);
    return data.tickets.filter((t) => t.systemId === req.systemId && t.createdAt.slice(0, 10) >= req.releasedAt! && t.createdAt.slice(0, 10) <= until);
  }, [data, req]);

  if (!req) {
    return <Result status="404" title="需求不存在" extra={<Button onClick={() => navigate(-1)}>返回</Button>} />;
  }

  const system = data.systems.find((s) => s.systemId === req.systemId);
  const office = data.offices.find((o) => o.officeId === req.officeId);
  const owner = data.persons.find((p) => p.personId === req.ownerId);
  const main = data.mainReqs.find((m) => m.mainId === req.parentId);
  const currentIdx = REQ_STAGES.indexOf(req.stage);

  const personName = (pid: string) => data.persons.find((p) => p.personId === pid)?.name ?? pid;

  return (
    <div>
      <div className="page-title">
        需求 360 · {req.reqId} <Tag color={req.stage === "已上线" ? "success" : "processing"}>{req.stage}</Tag>
        {req.projectId && <Tag color="purple">信贷核心改造</Tag>}
      </div>
      <div className="page-desc">{req.title}</div>

      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Descriptions
          size="small"
          column={4}
          items={[
            { key: "1", label: "主需求", children: main ? `${main.mainId} ${main.title}` : req.parentId },
            { key: "2", label: "需求部门", children: req.demandDept },
            { key: "3", label: "开发处室", children: office?.officeName },
            { key: "4", label: "所属系统", children: system?.systemName },
            { key: "5", label: "负责人", children: owner?.name },
            { key: "6", label: "优先级", children: req.priority },
            { key: "7", label: "迭代", children: req.iterationId },
            { key: "8", label: "提出日期", children: req.submittedAt },
            { key: "9", label: "计划 INT 完成", children: req.intPlannedAt },
            {
              key: "10",
              label: "实际 INT 完成",
              children: req.intDoneAt ? (
                <span style={{ color: req.intDoneAt <= req.intPlannedAt ? "#22a06b" : "#e5484d" }}>
                  {req.intDoneAt}（{req.intDoneAt <= req.intPlannedAt ? "按期" : `逾期 ${diffDays(req.intPlannedAt, req.intDoneAt)} 天`}）
                </span>
              ) : req.intPlannedAt < ANCHOR ? (
                <span style={{ color: "#e5484d" }}>未完成（已超期 {diffDays(req.intPlannedAt, ANCHOR)} 天）</span>
              ) : (
                "未完成"
              ),
            },
            { key: "11", label: "代码合入", children: req.mergedAt ?? "未合入" },
            { key: "12", label: "上线日期", children: req.releasedAt ?? "未上线" },
            { key: "13", label: "有效开发时长", children: `${req.devEffortDays} 天（剔除搁置）` },
            { key: "14", label: "关联版本", children: req.releaseId ?? "—" },
          ]}
        />
      </div>

      <div className="chart-card" style={{ marginBottom: 14 }}>
        <div className="chart-card-title" style={{ marginBottom: 10 }}>环节时间线</div>
        <div className="stage-timeline">
          {REQ_STAGES.map((stage, i) => {
            const done = i < currentIdx || req.stage === "已上线";
            const current = stage === req.stage && req.stage !== "已上线";
            const doneAt = stage === "已上线" ? req.releasedAt : req.stageDoneAt[stage as DoneStage];
            const dur = stage !== "已上线" ? stageDuration(req, stage as DoneStage) : undefined;
            return (
              <div key={stage} className={`stage-node ${done ? "done" : ""} ${current ? "current" : ""}`}>
                <div className="stage-dot" />
                <div className="stage-name">{stage}</div>
                <div className="stage-date">{doneAt ?? (current ? `停留 ${diffDays(req.stageEnteredAt, ANCHOR)} 天` : "—")}</div>
                {dur !== undefined && <div className="stage-dur">耗时 {dur} 天</div>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="chart-card">
        <Tabs
          size="small"
          items={[
            {
              key: "commits",
              label: `关联 Commit（${fmtInt(commits.length)}）`,
              children: (
                <Table
                  size="small"
                  rowKey="hash"
                  dataSource={commits}
                  pagination={{ pageSize: 10, size: "small" }}
                  columns={[
                    { title: "Commit", dataIndex: "hash", width: 100 },
                    { title: "时间", dataIndex: "time", width: 140 },
                    { title: "提交人", dataIndex: "personId", width: 90, render: (v: string) => personName(v) },
                    { title: "分支", dataIndex: "branch", width: 160 },
                    { title: "净变更", dataIndex: "net", align: "right", render: (v: number, r) => <span style={{ color: r.isLarge ? "#e5484d" : undefined }}>{v}</span> },
                    { title: "业务+", dataIndex: "addBiz", align: "right" },
                    { title: "测试+", dataIndex: "addTest", align: "right" },
                    { title: "配置+", dataIndex: "addCfg", align: "right" },
                  ]}
                />
              ),
            },
            {
              key: "runs",
              label: `流水线执行（近 ${runs.length} 条）`,
              children: (
                <Table
                  size="small"
                  rowKey="runId"
                  dataSource={runs}
                  pagination={{ pageSize: 10, size: "small" }}
                  columns={[
                    { title: "执行", dataIndex: "runId", width: 110 },
                    { title: "环境", dataIndex: "env", width: 70 },
                    { title: "时间", render: (_, r) => `${r.date} ${r.time}`, width: 140 },
                    { title: "结果", dataIndex: "success", width: 80, render: (v: boolean) => (v ? <Tag color="success">成功</Tag> : <Tag color="error">失败</Tag>) },
                    { title: "拉取", render: (_, r) => r.stageMinutes.拉取, align: "right" },
                    { title: "构建", render: (_, r) => r.stageMinutes.构建, align: "right" },
                    { title: "测试", render: (_, r) => r.stageMinutes.测试, align: "right" },
                    { title: "部署", render: (_, r) => r.stageMinutes.部署, align: "right" },
                    { title: "总耗时(min)", dataIndex: "durationMin", align: "right" },
                    { title: "失败原因", dataIndex: "failureCategory", render: (v?: string) => v ?? "" },
                  ]}
                />
              ),
            },
            {
              key: "defects",
              label: `关联缺陷（${defects.length}）`,
              children: (
                <Table
                  size="small"
                  rowKey="defectId"
                  dataSource={defects}
                  pagination={{ pageSize: 10, size: "small" }}
                  columns={[
                    { title: "缺陷号", dataIndex: "defectId", width: 100 },
                    { title: "标题", dataIndex: "title" },
                    { title: "严重度", dataIndex: "severity", width: 90, render: (v: string) => <SeverityTag severity={v} /> },
                    { title: "状态", dataIndex: "status", width: 90 },
                    { title: "来源", dataIndex: "source", width: 100 },
                    { title: "创建", dataIndex: "createdAt", width: 110 },
                    { title: "解决", dataIndex: "resolvedAt", width: 110, render: (v?: string) => v ?? "—" },
                    { title: "处理人", dataIndex: "assigneeId", width: 90, render: (v: string) => personName(v) },
                  ]}
                />
              ),
            },
            {
              key: "tickets",
              label: `上线后工单（${tickets.length}）`,
              children: (
                <Table
                  size="small"
                  rowKey="ticketId"
                  dataSource={tickets}
                  pagination={{ pageSize: 10, size: "small" }}
                  columns={[
                    { title: "工单号", dataIndex: "ticketId", width: 100 },
                    { title: "标题", dataIndex: "title" },
                    { title: "分类", dataIndex: "category", width: 100 },
                    { title: "创建时间", dataIndex: "createdAt", width: 150 },
                    { title: "首响(h)", dataIndex: "responseHours", align: "right", render: (v?: number) => v ?? "—" },
                    { title: "解决(h)", dataIndex: "resolveHours", align: "right", render: (v?: number) => v ?? "—" },
                    { title: "超时", dataIndex: "isTimeout", width: 80, render: (v: boolean) => (v ? <Tag color="error">超时</Tag> : <Tag color="success">正常</Tag>) },
                  ]}
                />
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
