/** 流水线模块详情页（CI/CD 效能）：7 个指标 */
import { useMemo } from "react";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  buildTrend,
  envStats,
  failedRuns,
  fixHoursTrend,
  pipelineInventory,
  pipelineKpis,
  rollbackList,
  rollbackTrend,
  runTrend,
  runsOf,
  successTrend,
} from "../../metrics/pipeline";
import { axisChart, pieChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { runDrill } from "../../components/drills";
import { fmtHours, fmtInt, fmtMinutes, fmtPct } from "../../utils/format";
import { prevRange } from "../../utils/date";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

export function PipelineModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const PREV: MetricFilter = useMemo(() => ({ ...prevRange(F.start, F.end), granularity: F.granularity }), [F]);

  const k = useMemo(() => pipelineKpis(data, F), [data, F]);
  const kPrev = useMemo(() => pipelineKpis(data, PREV), [data, PREV]);
  const envs = useMemo(() => envStats(data, F), [data, F]);
  const builds = useMemo(() => buildTrend(data, F), [data, F]);
  const success = useMemo(() => successTrend(data, F), [data, F]);
  const rollback = useMemo(() => rollbackTrend(data, { ...F, start: "2025-08-01" }), [data, F]);
  const inventory = useMemo(() => pipelineInventory(data, F), [data, F]);
  const runs = useMemo(() => runTrend(data, F), [data, F]);
  const fixes = useMemo(() => fixHoursTrend(data, F), [data, F]);
  const failCats = useMemo(() => {
    const rows = failedRuns(data, F);
    const byCat = new Map<string, number>();
    for (const r of rows) byCat.set(r.failureCategory ?? "其他", (byCat.get(r.failureCategory ?? "其他") ?? 0) + 1);
    return [...byCat.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [data, F]);

  return (
    <div>
      <div className="page-title">流水线模块（CI/CD 效能）</div>
      <div className="page-desc">数据来源：流水线平台 · 已过滤无效执行 · 环境：测试 / 预发 / 生产</div>

      <KpiRow>
        <KpiCard label="流水线总数" value={fmtInt(k.pipelineTotal)} sub="可用状态存量（分环境/类别见下图）" />
        <KpiCard label="流水线执行次数" value={fmtInt(k.runs)} delta={kPrev.runs ? ((k.runs - kPrev.runs) / kPrev.runs) * 100 : null} deltaKind="pct" sub="周期内有效执行" />
        <KpiCard label="流水线成功率" value={fmtPct(k.successRate)} specId="pipe.successRate" rawValue={k.successRate} delta={k.successRate !== null && kPrev.successRate !== null ? k.successRate - kPrev.successRate : null} />
        <KpiCard label="构建平均耗时（全局）" value={fmtMinutes(k.avgBuildMin)} specId="pipe.avgBuild" rawValue={k.avgBuildMin} sub="成功流水线有效构建时长" />
        <KpiCard
          label="生产发布回滚率"
          value={fmtPct(k.rollbackRate)}
          specId="pipe.rollbackRate"
          rawValue={k.rollbackRate}
          sub={`生产发布 ${fmtInt(k.prodReleases)} · 回滚 ${fmtInt(k.rollbacks)}`}
          onClick={() => openDrill(runDrill(data, "生产回滚事件清单", rollbackList(data, F)))}
        />
        <KpiCard label="失败修复时长" value={fmtHours(k.failFixHours)} specId="pipe.fixHours" rawValue={k.failFixHours} sub="失败 → 下次成功的间隔均值" />
      </KpiRow>

      <SectionTitle title="分环境表现" />
      <ChartGrid cols={3}>
        <ChartCard
          title="分环境成功率"
          height={250}
          option={axisChart({
            categories: envs.map((e) => e.env),
            series: [{ name: "成功率", data: envs.map((e) => (e.successRate === null ? null : Math.round(e.successRate * 10) / 10)), color: C.good, showValues: true }],
            markLine: { value: 90, label: "目标 90%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              openDrill(runDrill(data, `${p.name}环境失败执行清单`, failedRuns(data, F).filter((r) => r.env === p.name)));
            },
          }}
          drillHint="点击环境 → 失败执行清单"
        />
        <ChartCard
          title="流水线平均构建时长（分环境）"
          subtitle="成功执行的有效构建时长均值"
          height={250}
          option={axisChart({
            categories: builds.labels.map(shortMonth),
            series: builds.series.map((s) => ({ name: s.name, data: s.data, type: "line" as const })),
            yName: "分钟",
          })}
          onEvents={{
            click: () => openDrill(runDrill(data, "执行记录（近 300 条，含阶段耗时瀑布）", runsOf(data, F).slice(-300).reverse())),
          }}
          drillHint="点击 → 执行记录（拉取/构建/测试/部署各阶段耗时）"
        />
        <ChartCard
          title="流水线总数（环境 × 类别）"
          height={250}
          option={axisChart({
            categories: [...inventory.envs],
            stacked: true,
            series: inventory.series.map((s, i) => ({ name: s.name, data: s.data, color: [C.info, C.cyan, C.purple][i] })),
          })}
        />
      </ChartGrid>

      <SectionTitle title="稳定性" />
      <ChartGrid cols={3}>
        <ChartCard
          title="成功率趋势（全环境）"
          height={250}
          option={axisChart({
            categories: success.labels.map(shortMonth),
            series: [{ name: "成功率", data: success.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good }],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            markLine: { value: 90, label: "目标", color: C.warn },
          })}
        />
        <ChartCard
          title="生产发布回滚率月度趋势（近 13 个月）"
          subtitle="剧情提示：2026-04 出现回滚尖峰"
          height={250}
          option={axisChart({
            categories: rollback.labels.map(shortMonth),
            series: [{ name: "回滚率", data: rollback.values.map((v) => (v === null ? null : Math.round(v * 100) / 100)), type: "line", color: C.bad }],
            markLine: { value: 2, label: "目标 ≤2%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.dataIndex === undefined) return;
              const month = rollback.labels[p.dataIndex];
              openDrill(runDrill(data, `${month} 生产回滚事件`, rollbackList(data, { ...F, start: `${month}-01`, end: `${month}-31` })));
            },
          }}
          drillHint="点击月份 → 回滚事件清单"
        />
        <ChartCard
          title="失败修复时长趋势"
          height={250}
          option={axisChart({
            categories: fixes.labels.map(shortMonth),
            series: [{ name: "平均修复时长", data: fixes.values, color: C.warn }],
            yName: "小时",
            markLine: { value: 8, label: "目标 ≤8h", color: C.bad },
          })}
        />
      </ChartGrid>

      <ChartGrid cols={2}>
        <ChartCard
          title="执行次数趋势"
          height={240}
          option={axisChart({
            categories: runs.labels.map(shortMonth),
            series: [{ name: "执行次数", data: runs.values, color: C.info }],
          })}
        />
        <ChartCard
          title="失败原因分布"
          height={240}
          option={pieChart({ donut: true, data: failCats })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              openDrill(runDrill(data, `失败执行清单（${p.name}）`, failedRuns(data, F).filter((r) => (r.failureCategory ?? "其他") === p.name)));
            },
          }}
          drillHint="点击扇区 → 对应失败清单"
        />
      </ChartGrid>
    </div>
  );
}
