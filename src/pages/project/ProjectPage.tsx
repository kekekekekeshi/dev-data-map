/**
 * 项目交付视图（项目负责人）：端到端流动 + 风险预警。
 * 通过"项目作用域数据"复用全部指标函数：需求按 projectId 圈定，事实按关联需求/所属系统圈定。
 */
import { useMemo } from "react";
import { Table, Tag } from "antd";
import { useNavigate } from "react-router-dom";
import { getMockData } from "../../mock";
import { PROJECT_XDHX } from "../../mock/catalog";
import { ANCHOR, diffDays } from "../../utils/date";
import type { MockData } from "../../types";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import { stageDistribution, stageDurationAvg, stageList, stageStayDays } from "../../metrics/requirement";
import { branchCompliance, iterationDelivery, iterationLateList, reqCommitVolume, violationMrs, commitRowsOf } from "../../metrics/repo";
import { buildTrend, envStats, failedRuns, fixHoursTrend, pipelineKpis, runsOf } from "../../metrics/pipeline";
import { defectBurndown, defectStatusSeverity, defectsOf, testKpis, testRunTrend } from "../../metrics/testing";
import { axisChart, funnelChart, pieChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, RiskTag, SectionTitle } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { commitDrill, defectDrill, mrDrill, reqDrill, runDrill } from "../../components/drills";
import { fmtInt, fmtMinutes, fmtPct, safeRate } from "../../utils/format";
import type { ReqStage } from "../../types";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

/** 把全量数据裁剪为项目作用域 */
function scopeToProject(data: MockData): MockData {
  const proj = PROJECT_XDHX;
  const reqs = data.requirements.filter((r) => r.projectId === proj.projectId);
  const reqSet = new Set(reqs.map((r) => r.reqId));
  const sysSet = new Set(proj.systemIds);
  return {
    ...data,
    systems: data.systems.filter((s) => sysSet.has(s.systemId)),
    mainReqs: data.mainReqs.filter((m) => m.mainId === "M-XDHX"),
    requirements: reqs,
    commitDaily: data.commitDaily.filter((c) => c.reqId !== undefined && reqSet.has(c.reqId)),
    mrs: data.mrs.filter((m) => m.reqId !== undefined && reqSet.has(m.reqId)),
    pipelines: data.pipelines.filter((p) => sysSet.has(p.systemId)),
    pipelineRuns: data.pipelineRuns.filter((r) => sysSet.has(r.systemId)),
    defects: data.defects.filter((d) => d.reqId !== undefined && reqSet.has(d.reqId)),
    testCases: data.testCases.filter((c) => sysSet.has(c.systemId)),
    testRuns: data.testRuns.filter((r) => sysSet.has(r.systemId)),
    tickets: data.tickets.filter((t) => sysSet.has(t.systemId)),
    qualitySnapshots: data.qualitySnapshots.filter((s) => sysSet.has(s.systemId)),
    alertHealth: data.alertHealth.filter((a) => sysSet.has(a.systemId)),
    releases: data.releases.filter((r) => sysSet.has(r.systemId)),
  };
}

export function ProjectPage() {
  const full = getMockData();
  const navigate = useNavigate();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));

  const data = useMemo(() => scopeToProject(full), [full]);
  const F: MetricFilter = useMemo(
    () => ({ start: filter.start, end: filter.end, granularity: filter.granularity }),
    [filter],
  );

  const reqs = data.requirements;
  const inflight = reqs.filter((r) => r.stage !== "已上线");

  const risk = useMemo(() => {
    const overdue = inflight.filter((r) => !r.intDoneAt && r.intPlannedAt < ANCHOR);
    const soon = inflight.filter((r) => !r.intDoneAt && r.intPlannedAt >= ANCHOR && diffDays(ANCHOR, r.intPlannedAt) <= 7);
    return { overdue, soon };
  }, [inflight]);

  const m = useMemo(() => {
    const iters = iterationDelivery(data, F);
    const planned = iters.reduce((a, i) => a + i.planned, 0);
    const onTime = iters.reduce((a, i) => a + i.onTime, 0);
    const pipe = pipelineKpis(data, F);
    const test = testKpis(data, F);
    return { iters, iterRate: safeRate(onTime, planned), pipe, test };
  }, [data, F]);

  const stageDist = useMemo(() => stageDistribution(data, { ...F, start: "2025-08-01" }), [data, F]);
  const stageCompare = useMemo(() => {
    const proj = stageDurationAvg(data, { ...F, start: "2025-08-01" }, "inflight");
    const global = stageDurationAvg(full, { ...F, start: "2025-08-01" }, "inflight");
    return { proj, global };
  }, [data, full, F]);
  const commitVolume = useMemo(() => reqCommitVolume(data, { ...F, start: "2025-08-01" }, 12), [data, F]);
  const compliance = useMemo(() => branchCompliance(data, { ...F, start: "2025-08-01" }), [data, F]);
  const envs = useMemo(() => envStats(data, F), [data, F]);
  const builds = useMemo(() => buildTrend(data, F), [data, F]);
  const fixes = useMemo(() => fixHoursTrend(data, F), [data, F]);
  const burndown = useMemo(() => defectBurndown(data, F), [data, F]);
  const defectDist = useMemo(() => defectStatusSeverity(data, { ...F, start: "2025-08-01" }), [data, F]);
  const testTrend = useMemo(() => testRunTrend(data, F), [data, F]);

  const stageOrder: ReqStage[] = ["接收", "分析", "排期", "开发", "INT测试", "UAT", "待上线"];

  return (
    <div>
      <div className="page-title">项目交付视图 · {PROJECT_XDHX.name}</div>
      <div className="page-desc">
        跨系统：信贷核心 / 对公信贷管理 / 核心账务 · 子需求 {reqs.length} 条 · 负责人 李明
        {persona.key === "project" && "（当前身份）"} · 需求全生命周期口径，流水线/测试按 {F.start} ~ {F.end}
      </div>

      <KpiRow>
        <KpiCard label="在途需求" value={fmtInt(inflight.length)} sub={`已上线 ${reqs.length - inflight.length} / 共 ${reqs.length}`} />
        <KpiCard
          label="风险需求"
          value={fmtInt(risk.overdue.length + risk.soon.length)}
          sub={`超期 ${risk.overdue.length} · 临期(7天) ${risk.soon.length}`}
          upIsGood={false}
          onClick={() => openDrill(reqDrill(data, "风险需求清单（超期 + 临期）", [...risk.overdue, ...risk.soon]))}
        />
        <KpiCard label="迭代代码交付达成率" value={fmtPct(m.iterRate)} specId="repo.iterationRate" rawValue={m.iterRate} sub="按时合入 ÷ 迭代规划" />
        <KpiCard label="流水线成功率" value={fmtPct(m.pipe.successRate)} specId="pipe.successRate" rawValue={m.pipe.successRate} sub={`${fmtInt(m.pipe.runs)} 次执行（项目 3 系统）`} />
        <KpiCard label="缺陷解决率" value={fmtPct(m.test.resolveRate)} specId="test.resolveRate" rawValue={m.test.resolveRate} sub={`${fmtInt(m.test.resolvedDefects)}/${fmtInt(m.test.totalDefects)}（关联本项目需求）`} />
        <KpiCard label="自动化用例通过率" value={fmtPct(m.test.passRate)} specId="test.passRate" rawValue={m.test.passRate} sub={`单轮平均 ${fmtMinutes(m.test.avgRoundMin)}`} />
      </KpiRow>

      <SectionTitle title="需求流动" desc="开发环节堆积即为瓶颈信号，结合停留时长看风险" />
      <ChartGrid cols={2}>
        <ChartCard
          title="需求整体进展（环节分布）"
          subtitle="全量子需求当前所处环节"
          height={300}
          option={funnelChart({
            data: stageOrder.map((s) => ({ name: s, value: stageDist.find((x) => x.stage === s)?.count ?? 0 })),
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (!p.name) return;
              openDrill(reqDrill(data, `「${p.name}」环节需求清单`, stageList(data, { ...F, start: "2025-08-01" }, p.name as ReqStage)));
            },
          }}
          drillHint="点击环节 → 该环节需求清单"
        />
        <ChartCard
          title="环节平均耗时：本项目 vs 全局"
          subtitle="在途需求口径（已完成环节的平均耗时）"
          height={300}
          option={axisChart({
            categories: stageCompare.proj.map((s) => s.stage),
            series: [
              { name: "本项目", data: stageCompare.proj.map((s) => (s.avgDays === null ? null : Math.round(s.avgDays * 10) / 10)), color: C.warn },
              { name: "全局均值", data: stageCompare.global.map((s) => (s.avgDays === null ? null : Math.round(s.avgDays * 10) / 10)), color: C.neutral },
            ],
            yName: "天",
          })}
        />
      </ChartGrid>

      <SectionTitle title="需求清单" desc="点击需求行 → 需求 360（环节时间线 + Commit + 流水线 + 缺陷）" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          dataSource={inflight.map((r) => ({ ...r, key: r.reqId }))}
          pagination={{ pageSize: 10, size: "small" }}
          onRow={(row) => ({ onClick: () => navigate(`/detail/requirement/${row.reqId}`), className: "clickable-row" })}
          columns={[
            { title: "需求号", dataIndex: "reqId", width: 100 },
            { title: "需求名称", dataIndex: "title", ellipsis: true },
            { title: "系统", dataIndex: "systemId", width: 110, render: (v: string) => data.systems.find((s) => s.systemId === v)?.systemName ?? v },
            { title: "当前环节", dataIndex: "stage", width: 90, render: (v: string) => <Tag>{v}</Tag> },
            {
              title: "环节停留(天)",
              width: 110,
              align: "right",
              render: (_, r) => {
                const d = stageStayDays(r);
                return <span style={{ color: d > 14 ? C.bad : d > 7 ? C.warn : undefined }}>{d}</span>;
              },
              sorter: (a, b) => stageStayDays(a) - stageStayDays(b),
              defaultSortOrder: "descend",
            },
            { title: "计划 INT 完成", dataIndex: "intPlannedAt", width: 116 },
            {
              title: "风险",
              width: 80,
              render: (_, r) =>
                !r.intDoneAt && r.intPlannedAt < ANCHOR ? <RiskTag level="超期" /> : !r.intDoneAt && diffDays(ANCHOR, r.intPlannedAt) <= 7 ? <RiskTag level="临期" /> : <RiskTag level="正常" />,
            },
            { title: "优先级", dataIndex: "priority", width: 70 },
          ]}
        />
      </div>

      <SectionTitle title="代码与集成" />
      <ChartGrid cols={3}>
        <ChartCard
          title="需求代码提交量 TOP"
          subtitle="需求从开发启动到合入主干的关联有效 Commit"
          height={260}
          option={axisChart({
            categories: commitVolume.map((r) => r.reqId),
            horizontal: true,
            series: [{ name: "Commit 数", data: commitVolume.map((r) => r.commits), color: C.info, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = commitVolume.find((x) => x.reqId === p.name);
              if (!row) return;
              const rows = commitRowsOf(data, { ...F, start: "2025-08-01" }).filter((c) => c.reqId === row.reqId);
              openDrill(commitDrill(data, `${row.reqId} 关联 Commit`, rows, row.title));
            },
          }}
          drillHint="点击需求 → Commit 清单"
        />
        <ChartCard
          title="分支使用合规率"
          subtitle="符合 Feature 分支规范合并的 MR 占比"
          height={260}
          option={pieChart({
            donut: true,
            data: [
              { name: "合规", value: compliance.compliant, color: C.good },
              { name: "违规", value: compliance.total - compliance.compliant, color: C.bad },
            ],
            title: fmtPct(compliance.rate),
          })}
          onEvents={{
            click: () => openDrill(mrDrill(data, "违规 MR 清单", violationMrs(data, { ...F, start: "2025-08-01" }))),
          }}
          drillHint="点击 → 违规 MR 清单（源分支 / 违规类型 / 提交人）"
        />
        <ChartCard
          title="迭代代码交付达成率"
          subtitle="按时合入主干需求 ÷ 迭代规划需求"
          height={260}
          option={axisChart({
            categories: m.iters.map((i) => i.name),
            series: [{ name: "达成率", data: m.iters.map((i) => (i.rate === null ? null : Math.round(i.rate))), color: C.cyan, showValues: true }],
            markLine: { value: 80, label: "目标 80%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            rotateLabels: 30,
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const it = m.iters.find((x) => x.name === p.name);
              if (it) openDrill(reqDrill(data, `${it.name} 未按时合入清单`, iterationLateList(data, F, it.iterationId), `迭代周期 ${it.range}`));
            },
          }}
          drillHint="点击迭代 → 未按时合入清单"
        />
      </ChartGrid>

      <SectionTitle title="流水线（项目 3 系统）" />
      <ChartGrid cols={3}>
        <ChartCard
          title="分环境成功率"
          subtitle="过滤无效执行"
          height={250}
          option={axisChart({
            categories: envs.map((e) => e.env),
            series: [{ name: "成功率", data: envs.map((e) => (e.successRate === null ? null : Math.round(e.successRate * 10) / 10)), color: C.good, showValues: true }],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            markLine: { value: 90, label: "目标 90%", color: C.warn },
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const rows = failedRuns(data, F).filter((r) => r.env === p.name);
              openDrill(runDrill(data, `${p.name}环境失败执行清单`, rows));
            },
          }}
          drillHint="点击环境 → 失败执行清单"
        />
        <ChartCard
          title="构建时长趋势（分环境）"
          subtitle="成功流水线有效构建时长均值"
          height={250}
          option={axisChart({
            categories: builds.labels.map(shortMonth),
            series: builds.series.map((s) => ({ name: s.name, data: s.data, type: "line" as const })),
            yName: "分钟",
          })}
          onEvents={{
            click: () => openDrill(runDrill(data, "流水线执行记录（近 200 条）", runsOf(data, F).slice(-200).reverse(), "各阶段耗时构成即瀑布")),
          }}
          drillHint="点击 → 执行记录（阶段耗时瀑布）"
        />
        <ChartCard
          title="失败修复时长"
          subtitle="同一流水线失败 → 修复成功的间隔"
          height={250}
          option={axisChart({
            categories: fixes.labels.map(shortMonth),
            series: [{ name: "平均修复时长", data: fixes.values, color: C.warn }],
            yName: "小时",
            markLine: { value: 8, label: "目标 ≤8h", color: C.bad },
          })}
        />
      </ChartGrid>

      <SectionTitle title="测试与缺陷（关联本项目需求）" />
      <ChartGrid cols={3}>
        <ChartCard
          title="缺陷燃尽"
          subtitle="新增 vs 解决"
          height={250}
          option={axisChart({
            categories: burndown.labels.map(shortMonth),
            series: [
              { name: "新增", data: burndown.created, type: "line", color: C.bad },
              { name: "解决", data: burndown.resolved, type: "line", color: C.good },
            ],
          })}
          onEvents={{
            click: () => openDrill(defectDrill(data, "本项目缺陷清单", defectsOf(data, { ...F, start: "2025-08-01" }))),
          }}
          drillHint="点击 → 缺陷明细"
        />
        <ChartCard
          title="缺陷状态分布"
          subtitle="全生命周期口径"
          height={250}
          option={pieChart({ donut: true, data: defectDist.byStatus.map((x, i) => ({ ...x, color: [C.info, C.warn, C.good, "#98a2b3", C.bad][i] })) })}
        />
        <ChartCard
          title="用例通过率与单轮测试时长"
          subtitle="自动化轮次口径"
          height={250}
          option={axisChart({
            categories: testTrend.labels.map(shortMonth),
            series: [
              { name: "通过率", data: testTrend.passRate.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good },
              { name: "单轮耗时(min)", data: testTrend.duration, color: C.neutral, yAxisIndex: 1 },
            ],
            yFmt: (v) => `${v}%`,
            y2Name: "min",
          })}
        />
      </ChartGrid>
    </div>
  );
}
