/**
 * 决策层驾驶舱（分管总/部门长）：深色大屏。
 * 定位：结果指标 + 横向对比 + 趋势；固定口径：全部门 · 近 12 个月 · 月粒度。
 */
import { useMemo } from "react";
import { Button, ConfigProvider, Table, theme as antdTheme } from "antd";
import { useNavigate } from "react-router-dom";
import { getMockData } from "../../mock";
import { ANCHOR, addDays, prevRange } from "../../utils/date";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  backlogAsOf,
  backlogOf,
  defectRateStats,
  defectRateTrend,
  mainProgress,
  monthlyReqTrend,
  monthReqList,
  onTimeStats,
  releaseDefects,
} from "../../metrics/requirement";
import { aiKpis, activeTrend, genRateTrend, officeAiRank } from "../../metrics/ai";
import { repoKpis } from "../../metrics/repo";
import { pipelineKpis } from "../../metrics/pipeline";
import { echoKpis, officeTicketRows } from "../../metrics/echo";
import { alertsBySystem, healthMatrix } from "../../metrics/monitor";
import { DashThemeContext } from "../../charts/EChart";
import { axisChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { DrillDrawer } from "../../components/DrillDrawer";
import { PersonaSwitch } from "../../components/PersonaSwitch";
import { useAppStore } from "../../store/app";
import { defectDrill, reqDrill, alertDrill } from "../../components/drills";
import { fmtHours, fmtInt, fmtNum, fmtPct, safeRate } from "../../utils/format";
import { monthOf } from "../../utils/date";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

export function ExecPage() {
  const data = getMockData();
  const navigate = useNavigate();
  const setFilter = useAppStore((s) => s.setFilter);
  const openDrill = useAppStore((s) => s.openDrill);

  /** 大屏固定口径：近 12 个月 · 月粒度 · 全部门 */
  const F: MetricFilter = useMemo(() => ({ start: addDays(ANCHOR, -364), end: ANCHOR, granularity: "month" }), []);
  const PREV: MetricFilter = useMemo(() => ({ ...prevRange(F.start, F.end), granularity: "month" }), [F]);

  const m = useMemo(() => {
    const onTime = onTimeStats(data, F);
    const onTimePrev = onTimeStats(data, PREV);
    const defect = defectRateStats(data, F);
    const backlog = backlogOf(data, F).length;
    const backlogPrevMonth = backlogAsOf(data, F, addDays(ANCHOR, -30));
    const pipe = pipelineKpis(data, F);
    const ai = aiKpis(data, F);
    const headcount = data.persons.filter((p) => p.active).length;
    const echo = echoKpis(data, F);
    const echoPrev = echoKpis(data, PREV);
    return { onTime, onTimePrev, defect, backlog, backlogPrevMonth, pipe, ai, headcount, echo, echoPrev };
  }, [data, F, PREV]);

  const progress = useMemo(() => mainProgress(data, F, "office"), [data, F]);
  const trend = useMemo(() => monthlyReqTrend(data, F), [data, F]);
  const defectTrend = useMemo(() => defectRateTrend(data, { ...F, granularity: "month" }), [data, F]);
  const aiActive = useMemo(() => activeTrend(data, F), [data, F]);
  const aiRank = useMemo(() => officeAiRank(data, F), [data, F]);
  const genRate = useMemo(() => genRateTrend(data, F), [data, F]);
  const alertTop = useMemo(() => alertsBySystem(data, { ...F, start: addDays(ANCHOR, -29) }, 10), [data, F]);
  const health = useMemo(() => {
    const coreIds = data.systems.filter((s) => s.criticality === "核心").map((s) => s.systemId);
    return healthMatrix(data, F, "month", coreIds);
  }, [data, F]);

  /** 处室效能排名 */
  const officeRank = useMemo(() => {
    const tickets = officeTicketRows(data, F);
    return data.offices
      .map((o) => {
        const fo = { ...F, officeId: o.officeId };
        const ot = onTimeStats(data, fo);
        const dr = defectRateStats(data, fo);
        const repo = repoKpis(data, fo);
        const aio = aiRank.find((x) => x.officeId === o.officeId);
        const tk = tickets.find((x) => x.officeId === o.officeId);
        return {
          key: o.officeId,
          officeId: o.officeId,
          name: o.officeName,
          onTimeRate: ot.rate,
          defectRate: dr.rate,
          backlog: backlogOf(data, fo).length,
          commitPerDev: repo.activeDevs ? Math.round((repo.commits / repo.activeDevs) * 10) / 10 : null,
          aiActiveRate: aio?.activeRate ?? null,
          timeoutRate: tk?.timeoutRate ?? null,
        };
      })
      .sort((a, b) => (b.onTimeRate ?? 0) - (a.onTimeRate ?? 0));
  }, [data, F, aiRank]);

  const gotoOffice = (officeId: string) => {
    setFilter({ officeId, systemId: undefined });
    navigate("/office");
  };

  const rateColor = (v: number | null, good: number, warn: number, higher = true) => {
    if (v === null) return undefined;
    const ok = higher ? v >= good : v <= good;
    const mid = higher ? v >= warn : v <= warn;
    return ok ? C.good : mid ? C.warn : C.bad;
  };

  return (
    <ConfigProvider theme={{ algorithm: antdTheme.darkAlgorithm, token: { colorPrimary: "#4d8dff", fontSize: 13 } }}>
      <DashThemeContext.Provider value="dark">
        <div className="exec-root">
          <div className="exec-header">
            <div className="exec-title">
              研发效能驾驶舱
              <span className="exec-title-sub">全部门 · 近 12 个月 · 数据截至 {ANCHOR}（模拟数据）</span>
            </div>
            <div className="exec-header-right">
              <PersonaSwitch dark />
              <Button size="small" ghost onClick={() => navigate("/office")}>
                进入工作台
              </Button>
            </div>
          </div>

          <div className="exec-body">
            {/* 核心 KPI 行 */}
            <KpiRow>
              <KpiCard
                label="需求按期完成率"
                value={fmtPct(m.onTime.rate)}
                specId="req.onTimeRate"
                rawValue={m.onTime.rate}
                delta={m.onTime.rate !== null && m.onTimePrev.rate !== null ? m.onTime.rate - m.onTimePrev.rate : null}
                onClick={() => navigate("/module/requirement")}
              />
              <KpiCard
                label="上线需求缺陷率"
                value={`${fmtNum(m.defect.rate, 2)} 件/需求`}
                specId="req.defectRate"
                rawValue={m.defect.rate}
                sub={`当期上线 ${fmtInt(m.defect.released)} 项 · 缺陷 ${fmtInt(m.defect.defects)} 件`}
                onClick={() => navigate("/module/requirement")}
              />
              <KpiCard
                label="积压需求总数"
                value={fmtInt(m.backlog)}
                specId="req.backlog"
                rawValue={m.backlog}
                delta={m.backlog - m.backlogPrevMonth}
                deltaKind="abs"
                upIsGood={false}
                sub="未上线子需求 · 环比 30 天前"
                onClick={() => navigate("/module/requirement")}
              />
              <KpiCard
                label="生产发布回滚率"
                value={fmtPct(m.pipe.rollbackRate)}
                specId="pipe.rollbackRate"
                rawValue={m.pipe.rollbackRate}
                sub={`生产发布 ${fmtInt(m.pipe.prodReleases)} 次 · 回滚 ${fmtInt(m.pipe.rollbacks)} 次`}
                onClick={() => navigate("/module/pipeline")}
              />
              <KpiCard
                label="AI 编程活跃率"
                value={fmtPct(safeRate(m.ai.totalActive, m.headcount))}
                specId="ai.activeRate"
                rawValue={safeRate(m.ai.totalActive, m.headcount)}
                sub={`活跃 ${fmtInt(m.ai.totalActive)} 人 / 在职 ${fmtInt(m.headcount)} 人`}
                onClick={() => navigate("/module/ai")}
              />
              <KpiCard
                label="工单平均响应时效"
                value={fmtHours(m.echo.avgResponseHours)}
                specId="echo.responseHours"
                rawValue={m.echo.avgResponseHours}
                delta={m.echo.avgResponseHours !== null && m.echoPrev.avgResponseHours !== null ? m.echo.avgResponseHours - m.echoPrev.avgResponseHours : null}
                deltaKind="abs"
                upIsGood={false}
                onClick={() => navigate("/module/echo")}
              />
            </KpiRow>

            <SectionTitle title="需求交付" desc="口径：子需求；规模与进度为主需求拆解口径" />
            <ChartGrid cols={2}>
              <ChartCard
                title="需求规模与进度（各处室）"
                subtitle="完成率 = 已完成 ÷ 需求规模"
                height={300}
                option={axisChart({
                  categories: progress.map((p) => p.name),
                  horizontal: true,
                  stacked: true,
                  series: [
                    { name: "已完成", data: progress.map((p) => p.done), color: C.good },
                    { name: "未完成", data: progress.map((p) => p.total - p.done), color: "#3a4a68" },
                  ],
                })}
                onEvents={{
                  click: (params) => {
                    const p = params as ClickParams;
                    const row = progress.find((x) => x.name === p.name);
                    if (row) gotoOffice(row.id);
                  },
                }}
                drillHint="点击处室条形 → 处室经营视图（携带处室上下文）"
              />
              <ChartCard
                title="需求数量月度趋势"
                subtitle="每月新增 / 上线（柱），在途存量（线）"
                height={300}
                option={axisChart({
                  categories: trend.labels.map(shortMonth),
                  series: [
                    { name: "新增", data: trend.added, color: C.info },
                    { name: "上线", data: trend.released, color: C.good },
                    { name: "在途", data: trend.inflight, type: "line", color: C.warn },
                  ],
                })}
                onEvents={{
                  click: (params) => {
                    const p = params as ClickParams;
                    if (p.dataIndex === undefined) return;
                    const month = trend.labels[p.dataIndex];
                    const kind = p.seriesName === "上线" ? "released" : p.seriesName === "在途" ? "inflight" : "added";
                    const kindLabel = p.seriesName ?? "新增";
                    openDrill(reqDrill(data, `${month} ${kindLabel}需求清单`, monthReqList(data, F, month, kind)));
                  },
                }}
                drillHint="点击柱/线 → 当月需求清单"
              />
            </ChartGrid>

            <SectionTitle title="组织效能对比" desc="点击处室行进入处室经营视图" />
            <div className="chart-card">
              <Table
                size="small"
                pagination={false}
                dataSource={officeRank}
                onRow={(row) => ({ onClick: () => gotoOffice(row.officeId), className: "clickable-row" })}
                columns={[
                  { title: "排名", width: 60, render: (_, __, i) => (i < 3 ? <b>{i + 1}</b> : i + 1) },
                  { title: "处室", dataIndex: "name", width: 120 },
                  {
                    title: "需求按期率",
                    dataIndex: "onTimeRate",
                    align: "right",
                    render: (v: number | null) => <span style={{ color: rateColor(v, 85, 79) }}>{fmtPct(v)}</span>,
                    sorter: (a, b) => (a.onTimeRate ?? 0) - (b.onTimeRate ?? 0),
                  },
                  {
                    title: "上线缺陷率(件/需求)",
                    dataIndex: "defectRate",
                    align: "right",
                    render: (v: number | null) => <span style={{ color: rateColor(v, 0.5, 0.58, false) }}>{fmtNum(v, 2)}</span>,
                    sorter: (a, b) => (a.defectRate ?? 0) - (b.defectRate ?? 0),
                  },
                  {
                    title: "积压需求",
                    dataIndex: "backlog",
                    align: "right",
                    sorter: (a, b) => a.backlog - b.backlog,
                    render: (v: number) => <span style={{ color: v > 150 ? C.bad : undefined }}>{fmtInt(v)}</span>,
                  },
                  { title: "人均 Commit", dataIndex: "commitPerDev", align: "right", render: (v: number | null) => fmtNum(v, 1), sorter: (a, b) => (a.commitPerDev ?? 0) - (b.commitPerDev ?? 0) },
                  {
                    title: "AI 活跃率",
                    dataIndex: "aiActiveRate",
                    align: "right",
                    render: (v: number | null) => <span style={{ color: rateColor(v, 60, 50) }}>{fmtPct(v)}</span>,
                    sorter: (a, b) => (a.aiActiveRate ?? 0) - (b.aiActiveRate ?? 0),
                  },
                  {
                    title: "工单超时率",
                    dataIndex: "timeoutRate",
                    align: "right",
                    render: (v: number | null) => <span style={{ color: rateColor(v, 10, 12, false) }}>{fmtPct(v)}</span>,
                    sorter: (a, b) => (a.timeoutRate ?? 0) - (b.timeoutRate ?? 0),
                  },
                ]}
              />
            </div>

            <SectionTitle title="质量与稳定" />
            <ChartGrid cols={3}>
              <ChartCard
                title="上线需求缺陷率趋势"
                subtitle="每月上线需求 14 天窗口内缺陷 ÷ 上线需求数"
                height={260}
                option={axisChart({
                  categories: defectTrend.labels.map(shortMonth),
                  series: [{ name: "缺陷率", data: defectTrend.rates.map((r) => (r === null ? null : Math.round(r * 100) / 100)), type: "line", color: C.warn }],
                  markLine: { value: 0.5, label: "目标 ≤0.5", color: C.bad },
                })}
                onEvents={{
                  click: (params) => {
                    const p = params as ClickParams;
                    if (p.dataIndex === undefined) return;
                    const month = defectTrend.labels[p.dataIndex];
                    const list = releaseDefects(data, F).filter((d) => monthOf(d.createdAt) === month || (d.releaseId && monthOf(d.createdAt) === month));
                    openDrill(defectDrill(data, `${month} 上线版本缺陷清单`, list));
                  },
                }}
                drillHint="点击月份 → 版本缺陷清单"
              />
              <ChartCard
                title="系统告警 TOP10（近 30 天）"
                subtitle="统一告警平台口径，分级统计"
                height={260}
                option={axisChart({
                  categories: alertTop.map((a) => a.name),
                  horizontal: true,
                  stacked: true,
                  rotateLabels: 0,
                  series: [
                    { name: "严重", data: alertTop.map((a) => a.critical), color: C.bad },
                    { name: "重要", data: alertTop.map((a) => a.major), color: C.warn },
                    { name: "一般", data: alertTop.map((a) => a.minor), color: "#3a4a68" },
                  ],
                })}
                onEvents={{
                  click: (params) => {
                    const p = params as ClickParams;
                    const row = alertTop.find((x) => x.name === p.name);
                    if (!row) return;
                    const rows = data.alertHealth.filter((a) => a.systemId === row.systemId && a.date >= addDays(ANCHOR, -29));
                    openDrill(alertDrill(data, `${row.name} 告警明细（近 30 天）`, rows));
                  },
                }}
                drillHint="点击系统 → 告警明细"
              />
              <ChartCard
                title="核心系统健康度（月度均分）"
                subtitle="运维综合算法评分 0-100；点击色块查看系统画像"
                height={260}
                option={{
                  ...healthOption(health),
                }}
                onEvents={{
                  click: (params) => {
                    const p = params as { value?: [number, number, number] };
                    if (!p.value) return;
                    const systemId = health.systemIds[p.value[1]];
                    if (systemId) navigate(`/detail/system/${systemId}`);
                  },
                }}
                drillHint="点击色块 → 系统画像"
              />
            </ChartGrid>

            <SectionTitle title="AI 转型投入产出" desc="CodeBuddy 研效 · 环比与等长上一周期对比" />
            <ChartGrid cols={3}>
              <ChartCard
                title="AI 活跃用户月度趋势"
                subtitle="统计时段内使用过对应功能的去重用户数"
                height={250}
                option={axisChart({
                  categories: aiActive.labels.map(shortMonth),
                  series: [
                    { name: "总活跃", data: aiActive.total, type: "line", color: C.info, area: true },
                    { name: "补全活跃", data: aiActive.completion, type: "line", color: C.cyan },
                    { name: "对话活跃", data: aiActive.chat, type: "line", color: C.purple },
                  ],
                })}
              />
              <ChartCard
                title="处室 AI 活跃率排名"
                subtitle="活跃去重用户 ÷ 在职人数"
                height={250}
                option={axisChart({
                  categories: aiRank.map((r) => r.name),
                  horizontal: true,
                  series: [{ name: "活跃率", data: aiRank.map((r) => (r.activeRate === null ? null : Math.round(r.activeRate * 10) / 10)), color: C.info, showValues: true }],
                  yFmt: (v) => `${v}%`,
                  tooltipSuffix: "%",
                })}
                onEvents={{
                  click: (params) => {
                    const p = params as ClickParams;
                    const row = aiRank.find((x) => x.name === p.name);
                    if (row) {
                      setFilter({ officeId: row.officeId, systemId: undefined });
                      navigate("/module/ai");
                    }
                  },
                }}
                drillHint="点击处室 → AI 模块详情页"
              />
              <ChartCard
                title="代码生成率月度趋势"
                subtitle="AI 生成代码行 ÷ 总新增代码行（加权）"
                height={250}
                option={axisChart({
                  categories: genRate.labels.map(shortMonth),
                  series: [{ name: "代码生成率", data: genRate.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good, area: true }],
                  markLine: { value: 30, label: "目标 30%", color: C.warn },
                  yFmt: (v) => `${v}%`,
                  tooltipSuffix: "%",
                })}
              />
            </ChartGrid>
          </div>
          <DrillDrawer />
        </div>
      </DashThemeContext.Provider>
    </ConfigProvider>
  );
}

function healthOption(health: { buckets: string[]; systems: string[]; cells: Array<[number, number, number | null]> }) {
  return {
    tooltip: {
      position: "top",
      formatter: (p: { value: [number, number, number | null] }) => `${health.systems[p.value[1]]} · ${health.buckets[p.value[0]]}：${p.value[2] ?? "—"} 分`,
    },
    grid: { left: 8, right: 16, top: 8, bottom: 40, containLabel: true },
    xAxis: { type: "category", data: health.buckets.map(shortMonth), splitArea: { show: true } },
    yAxis: { type: "category", data: health.systems, axisLabel: { fontSize: 9, interval: 0 }, splitArea: { show: true } },
    visualMap: {
      min: 60,
      max: 100,
      orient: "horizontal",
      left: "center",
      bottom: 0,
      inRange: { color: ["#e5484d", "#f5a623", "#22a06b"] },
      textStyle: { fontSize: 10, color: "#8ea0bd" },
    },
    series: [{ type: "heatmap", data: health.cells.filter((c) => c[2] !== null) }],
  };
}
