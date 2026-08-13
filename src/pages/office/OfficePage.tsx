/**
 * 处室经营视图（处经理）：本处室过程管理，对标部门均值。
 * 默认筛选：本处室 · 近 90 天 · 周粒度（persona 联动，可全局切换）。
 */
import { useMemo } from "react";
import { Alert, Table, Tag } from "antd";
import { useNavigate } from "react-router-dom";
import { getMockData } from "../../mock";
import { ANCHOR, addDays } from "../../utils/date";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  AGE_BUCKETS,
  backlogAsOf,
  backlogList,
  backlogMatrix,
  backlogOf,
  onTimeStats,
  stageDurationAvg,
  stageDurationTrend,
  stageList,
} from "../../metrics/requirement";
import { acceptRateHistogram, acceptRateTrend, genRateTrend, aiKpis, personAiRank } from "../../metrics/ai";
import { commitRowsOf, commitTrend, iterationDelivery, largeRateTrend, netComposition, personEfficiency, repoKpis } from "../../metrics/repo";
import { qualityKpis, systemQualityRows } from "../../metrics/quality";
import { defectStatusSeverity, systemDefectTop, defectsOf } from "../../metrics/testing";
import { echoKpis, systemTicketRows, ticketsOf } from "../../metrics/echo";
import { axisChart, gaugeChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, GateTag, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { backlogDrill, commitDrill, defectDrill, issueDrill, reqDrill, ticketDrill } from "../../components/drills";
import { fmtInt, fmtNum, fmtPct, safeRate } from "../../utils/format";
import type { ReqStage } from "../../types";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

export function OfficePage() {
  const data = getMockData();
  const navigate = useNavigate();
  const filter = useAppStore((s) => s.filter);
  const setFilter = useAppStore((s) => s.setFilter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));

  const officeId = filter.officeId ?? persona.officeId ?? "O4";
  const office = data.offices.find((o) => o.officeId === officeId)!;
  const F: MetricFilter = useMemo(() => ({ ...filter, officeId }), [filter, officeId]);
  /** 部门整体（对标基准） */
  const DEPT: MetricFilter = useMemo(() => ({ start: filter.start, end: filter.end, granularity: filter.granularity }), [filter]);

  const m = useMemo(() => {
    const onTime = onTimeStats(data, F);
    const onTimeDept = onTimeStats(data, DEPT);
    const backlog = backlogOf(data, F).length;
    const backlogPrev = backlogAsOf(data, F, addDays(ANCHOR, -30));
    const repo = repoKpis(data, F);
    const quality = qualityKpis(data, F);
    const echo = echoKpis(data, F);
    const iters = iterationDelivery(data, F);
    const iterPlanned = iters.reduce((a, i) => a + i.planned, 0);
    const iterOnTime = iters.reduce((a, i) => a + i.onTime, 0);
    return { onTime, onTimeDept, backlog, backlogPrev, repo, quality, echo, iterRate: safeRate(iterOnTime, iterPlanned) };
  }, [data, F, DEPT]);

  const backlogBySystem = useMemo(() => backlogMatrix(data, F, "system"), [data, F]);
  const stageAvgInflight = useMemo(() => stageDurationAvg(data, F, "inflight"), [data, F]);
  const stageAvgReleased = useMemo(() => stageDurationAvg(data, F, "released"), [data, F]);
  const stageTrend = useMemo(() => stageDurationTrend(data, { ...F, start: addDays(ANCHOR, -364) }, "released"), [data, F]);
  const commits = useMemo(() => commitTrend(data, F), [data, F]);
  const composition = useMemo(() => netComposition(data, F), [data, F]);
  const largeTrend = useMemo(() => largeRateTrend(data, F), [data, F]);
  const persons = useMemo(() => {
    const eff = personEfficiency(data, F);
    const ai = new Map(personAiRank(data, F).map((p) => [p.personId, p]));
    return eff.map((e) => ({ ...e, acceptRate: ai.get(e.personId)?.acceptRate ?? null }));
  }, [data, F]);
  const aiOffice = useMemo(() => aiKpis(data, F), [data, F]);
  const headcount = useMemo(() => data.persons.filter((p) => p.officeId === officeId && p.active).length, [data, officeId]);
  const histogram = useMemo(() => acceptRateHistogram(data, F), [data, F]);
  const acceptTrend = useMemo(() => acceptRateTrend(data, F), [data, F]);
  const genTrend = useMemo(() => genRateTrend(data, F), [data, F]);
  const qualityRows = useMemo(() => systemQualityRows(data, F), [data, F]);
  const defectDist = useMemo(() => defectStatusSeverity(data, F), [data, F]);
  const defectTop = useMemo(() => systemDefectTop(data, F, 6), [data, F]);
  const ticketRows = useMemo(() => systemTicketRows(data, F), [data, F]);

  const bucketColors = [C.good, C.info, C.neutral, C.warn, C.bad];

  return (
    <div>
      <div className="page-title">处室经营视图 · {office.officeName}</div>
      <div className="page-desc">
        过程指标 + 组内分布 + 对标部门均值 · {F.start} ~ {F.end}
        {persona.key === "office" && `｜当前身份：${persona.personName}`}
      </div>

      <KpiRow>
        <KpiCard
          label="本处需求按期率"
          value={fmtPct(m.onTime.rate)}
          specId="req.onTimeRate"
          rawValue={m.onTime.rate}
          delta={m.onTime.rate !== null && m.onTimeDept.rate !== null ? m.onTime.rate - m.onTimeDept.rate : null}
          sub={`部门均值 ${fmtPct(m.onTimeDept.rate)} · 环比列为差值`}
        />
        <KpiCard label="积压需求" value={fmtInt(m.backlog)} specId="req.backlog" rawValue={m.backlog} delta={m.backlog - m.backlogPrev} deltaKind="abs" upIsGood={false} sub="环比 30 天前" />
        <KpiCard label="有效活跃开发人数" value={`${fmtInt(m.repo.activeDevs)}`} sub={`本处在职 ${headcount} 人 · 有效 Commit ≥1`} />
        <KpiCard label="千行代码问题率" value={fmtNum(m.quality.issuePerKloc, 1)} specId="quality.issuePerKloc" rawValue={m.quality.issuePerKloc} sub={`未解决 ${fmtInt(m.quality.issues)} 个问题`} />
        <KpiCard label="工单超时占比" value={fmtPct(m.echo.timeoutRate)} specId="echo.timeoutRate" rawValue={m.echo.timeoutRate} sub={`超时阈值 10h · 超时 ${fmtInt(m.echo.timeoutCount)} 单`} />
        <KpiCard label="迭代代码交付达成率" value={fmtPct(m.iterRate)} specId="repo.iterationRate" rawValue={m.iterRate} sub="按时合入 ÷ 迭代规划需求" />
      </KpiRow>

      <SectionTitle title="需求管理" desc="账龄红段（>200 天）是治理重点，点击即得带负责人的清单" />
      <ChartGrid cols={2}>
        <ChartCard
          title="积压需求账龄分布（按系统）"
          subtitle="未上线子需求按未处理时间分段"
          height={290}
          option={axisChart({
            categories: backlogBySystem.map((r) => r.name),
            horizontal: true,
            stacked: true,
            series: AGE_BUCKETS.map((b, i) => ({ name: b.label, data: backlogBySystem.map((r) => r.buckets[i]), color: bucketColors[i] })),
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const sys = backlogBySystem.find((x) => x.name === p.name);
              const bucket = AGE_BUCKETS.find((b) => b.label === p.seriesName);
              if (!sys) return;
              const list = backlogList(data, { ...F, systemId: sys.id }, bucket?.key);
              openDrill(backlogDrill(data, `${sys.name} 积压需求（${bucket?.label ?? "全部"}）`, list));
            },
          }}
          drillHint="点击账龄段 → 积压需求清单（需求号 / 停留天数 / 环节 / 负责人）"
        />
        <ChartCard
          title="需求环节耗时构成"
          subtitle="各环节平均耗时：在途需求（部分环节）vs 已上线需求（完整链路）"
          height={290}
          option={axisChart({
            categories: stageAvgInflight.map((s) => s.stage),
            series: [
              { name: "已上线口径", data: stageAvgReleased.map((s) => (s.avgDays === null ? null : Math.round(s.avgDays * 10) / 10)), color: C.good },
              { name: "在途口径", data: stageAvgInflight.map((s) => (s.avgDays === null ? null : Math.round(s.avgDays * 10) / 10)), color: C.warn },
            ],
            yName: "天",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (!p.name) return;
              const list = stageList(data, F, p.name as ReqStage);
              openDrill(reqDrill(data, `「${p.name}」环节在途需求清单`, list));
            },
          }}
          drillHint="点击环节 → 该环节在途需求清单"
        />
      </ChartGrid>
      <ChartGrid cols={1}>
        <ChartCard
          title="已上线需求环节耗时月度趋势（近 12 个月）"
          subtitle="按环节完成月份归组的平均耗时"
          height={250}
          option={axisChart({
            categories: stageTrend.labels.map(shortMonth),
            series: stageTrend.series.map((s) => ({ name: s.name, data: s.data, type: "line" as const })),
            yName: "天",
          })}
        />
      </ChartGrid>

      <SectionTitle title="团队产能" desc={`大提交阈值：净变更 500 行；目标占比 ≤10%`} />
      <ChartGrid cols={3}>
        <ChartCard
          title="Commit 与净变更趋势"
          subtitle="有效 Commit（柱）与净变更行数（线）"
          height={250}
          option={axisChart({
            categories: commits.labels.map(shortMonth),
            series: [
              { name: "有效 Commit", data: commits.commits, color: C.info },
              { name: "净变更行", data: commits.net, type: "line", color: C.cyan, yAxisIndex: 1 },
            ],
            yName: "次",
            y2Name: "行",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.dataIndex === undefined) return;
              const rows = commitRowsOf(data, F).slice(0, 200);
              openDrill(commitDrill(data, `本处 Commit 明细（抽样）`, rows));
            },
          }}
          drillHint="点击 → Commit 明细（按需派生）"
        />
        <ChartCard
          title="净代码变更构成"
          subtitle="业务代码 / 测试代码 / 配置文件"
          height={250}
          option={axisChart({
            categories: composition.labels.map(shortMonth),
            stacked: true,
            series: [
              { name: "业务代码", data: composition.biz, color: C.info },
              { name: "测试代码", data: composition.test, color: C.good },
              { name: "配置文件", data: composition.cfg, color: C.neutral },
            ],
            yName: "行",
          })}
        />
        <ChartCard
          title="大提交占比趋势"
          subtitle="净变更 >500 行的 Commit ÷ 有效 Commit"
          height={250}
          option={axisChart({
            categories: largeTrend.labels.map(shortMonth),
            series: [{ name: "大提交占比", data: largeTrend.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.bad }],
            markLine: { value: 10, label: "目标 ≤10%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{
            click: () => {
              const rows = commitRowsOf(data, F).filter((r) => r.largeCommits > 0);
              openDrill(commitDrill(data, "本处大提交清单", rows, "净变更 >500 行", true));
            },
          }}
          drillHint="点击 → 大提交清单（Commit / 行数 / 关联需求 / 提交人）"
        />
      </ChartGrid>

      {persona.canSeePersonal ? (
        <>
          <SectionTitle title="人员效能一览" desc="点击人员行 → 个人工作台（携带人员上下文）" />
          <div className="chart-card" style={{ marginBottom: 14 }}>
            <Table
              size="small"
              dataSource={persons}
              rowKey="personId"
              pagination={{ pageSize: 10, size: "small" }}
              onRow={(row) => ({ onClick: () => navigate(`/detail/person/${row.personId}`), className: "clickable-row" })}
              columns={[
                { title: "姓名", dataIndex: "name", width: 90, render: (v, r) => (r.active ? v : <span style={{ color: "#98a2b3" }}>{v}（离职）</span>) },
                { title: "角色", dataIndex: "role", width: 70 },
                { title: "有效 Commit", dataIndex: "commits", align: "right", sorter: (a, b) => a.commits - b.commits, defaultSortOrder: "descend" },
                { title: "净变更行", dataIndex: "netLines", align: "right", render: (v: number) => fmtInt(v), sorter: (a, b) => a.netLines - b.netLines },
                { title: "大提交", dataIndex: "largeCommits", align: "right", sorter: (a, b) => a.largeCommits - b.largeCommits },
                {
                  title: "大提交占比",
                  dataIndex: "largeRate",
                  align: "right",
                  sorter: (a, b) => (a.largeRate ?? 0) - (b.largeRate ?? 0),
                  render: (v: number | null) => <span style={{ color: v !== null && v > 20 ? C.bad : v !== null && v > 10 ? C.warn : undefined, fontWeight: v !== null && v > 20 ? 600 : 400 }}>{fmtPct(v)}</span>,
                },
                { title: "AI 采纳率", dataIndex: "acceptRate", align: "right", render: (v: number | null) => fmtPct(v), sorter: (a, b) => (a.acceptRate ?? 0) - (b.acceptRate ?? 0) },
                { title: "活跃天数", dataIndex: "activeDays", align: "right" },
              ]}
            />
          </div>
        </>
      ) : (
        <Alert type="info" showIcon style={{ marginBottom: 14 }} message="人员粒度数据仅处经理及以上身份可见（当前身份无权限）" />
      )}

      <SectionTitle title="AI 采纳" />
      <ChartGrid cols={3}>
        <ChartCard
          title="本处 AI 活跃率"
          subtitle="活跃去重用户 ÷ 在职人数"
          height={240}
          option={gaugeChart({ value: safeRate(aiOffice.totalActive, headcount), name: "活跃率", target: 60 })}
          onEvents={{ click: () => { setFilter({ officeId }); navigate("/module/ai"); } }}
          drillHint="点击 → AI 模块详情页"
        />
        <ChartCard
          title="人员补全采纳率分布"
          subtitle="口径：个人采纳数 ÷ 个人生成数（样本 ≥50 次）"
          height={240}
          option={axisChart({
            categories: histogram.map((b) => b.label),
            series: [{ name: "人数", data: histogram.map((b) => b.count), color: C.purple }],
            rotateLabels: 30,
          })}
          onEvents={{
            click: () => {
              if (!persona.canSeePersonal) return;
              const rows = personAiRank(data, F).map((p) => ({ ...p }));
              openDrill({
                title: "本处人员 AI 采纳明细",
                columns: [
                  { key: "name", title: "姓名", width: 90 },
                  { key: "activeDays", title: "活跃天数", width: 90 },
                  { key: "gen", title: "生成(次)", width: 90 },
                  { key: "accept", title: "采纳(次)", width: 90 },
                  { key: "acceptRate", title: "采纳率", width: 90, render: (v) => fmtPct(v as number | null) },
                  { key: "aiLines", title: "AI 生成行", width: 100 },
                  { key: "genRate", title: "代码生成率", width: 100, render: (v) => fmtPct(v as number | null) },
                ],
                rows: rows as unknown as Record<string, unknown>[],
              });
            },
          }}
          drillHint={persona.canSeePersonal ? "点击 → 人员采纳明细" : "人员明细需处经理及以上权限"}
        />
        <ChartCard
          title="采纳率与代码生成率趋势"
          subtitle="加权口径：分子和 ÷ 分母和"
          height={240}
          option={axisChart({
            categories: acceptTrend.labels.map(shortMonth),
            series: [
              { name: "补全采纳率", data: acceptTrend.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info },
              { name: "代码生成率", data: genTrend.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good },
            ],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
        />
      </ChartGrid>

      <SectionTitle title="质量与测试" desc="质检口径：int 分支最新快照" />
      <ChartGrid cols={2}>
        <ChartCard title="系统质量阈状态" subtitle="点击行 → 质检问题清单（规则 / 文件:行）" height={290}>
          <Table
            size="small"
            dataSource={qualityRows}
            rowKey="systemId"
            pagination={false}
            scroll={{ y: 240 }}
            onRow={(row) => ({ onClick: () => openDrill(issueDrill(data, `${row.name} 质检问题清单`, row.snapshot)), className: "clickable-row" })}
            columns={[
              { title: "系统", dataIndex: "name", width: 110 },
              { title: "质量阈", dataIndex: "gatePassed", width: 76, render: (v: boolean) => <GateTag passed={v} /> },
              { title: "问题数", dataIndex: "issues", align: "right", width: 80, render: (v: number) => fmtInt(v) },
              {
                title: "千行问题率",
                dataIndex: "issuePerKloc",
                align: "right",
                width: 100,
                render: (v: number) => <span style={{ color: v > 5 ? C.bad : undefined, fontWeight: v > 5 ? 600 : 400 }}>{fmtNum(v, 1)}</span>,
                sorter: (a, b) => a.issuePerKloc - b.issuePerKloc,
                defaultSortOrder: "descend",
              },
              { title: "阻断", dataIndex: "blocker", align: "right", width: 60, render: (v: number) => (v > 0 ? <Tag color="error">{v}</Tag> : "0") },
              { title: "覆盖率", dataIndex: "coverageLine", align: "right", width: 80, render: (v: number) => fmtPct(v) },
              { title: "重复率", dataIndex: "duplication", align: "right", width: 80, render: (v: number) => fmtPct(v) },
            ]}
          />
        </ChartCard>
        <ChartCard
          title="缺陷状态 × 严重程度"
          subtitle="统计周期内创建的缺陷"
          height={290}
          option={axisChart({
            categories: [...defectDist.severities],
            stacked: true,
            series: defectDist.series.map((s, i) => ({ name: s.name, data: s.data, color: [C.info, C.warn, C.good, "#98a2b3", C.bad][i] })),
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const list = defectsOf(data, F).filter((d) => d.severity === p.name && (!p.seriesName || d.status === p.seriesName));
              openDrill(defectDrill(data, `缺陷清单（${p.seriesName ?? ""} · ${p.name}）`, list));
            },
          }}
          drillHint="点击色块 → 缺陷清单"
        />
      </ChartGrid>
      <ChartGrid cols={2}>
        <ChartCard
          title="系统缺陷 TOP"
          subtitle="统计周期内缺陷数最多的系统"
          height={250}
          option={axisChart({
            categories: defectTop.map((d) => d.name),
            horizontal: true,
            series: [{ name: "缺陷数", data: defectTop.map((d) => d.count), color: C.warn, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = defectTop.find((x) => x.name === p.name);
              if (row) openDrill(defectDrill(data, `${row.name} 缺陷清单`, defectsOf(data, { ...F, systemId: row.systemId })));
            },
          }}
          drillHint="点击系统 → 缺陷清单"
        />
        <ChartCard
          title="所辖系统工单量与响应时效"
          subtitle="柱：工单量；线：平均首响时长"
          height={250}
          option={axisChart({
            categories: ticketRows.map((t) => t.name),
            series: [
              { name: "工单量", data: ticketRows.map((t) => t.tickets), color: C.info },
              { name: "平均首响(h)", data: ticketRows.map((t) => (t.avgResponseHours === null ? null : Math.round(t.avgResponseHours * 10) / 10)), type: "line", color: C.bad, yAxisIndex: 1 },
            ],
            yName: "单",
            y2Name: "小时",
            rotateLabels: 20,
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = ticketRows.find((x) => x.name === p.name);
              if (row) openDrill(ticketDrill(data, `${row.name} 工单清单`, ticketsOf(data, { ...F, systemId: row.systemId })));
            },
          }}
          drillHint="点击系统 → 工单明细清单"
        />
      </ChartGrid>
    </div>
  );
}
