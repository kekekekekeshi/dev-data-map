/** 测试模块详情页：8 组指标（含自动化指标） */
import { useMemo } from "react";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  casePriorityTrend,
  caseTrend,
  casesOf,
  defectStatusSeverity,
  defectsOf,
  officeDefectDist,
  systemDefectTop,
  testKpis,
  testRunTrend,
} from "../../metrics/testing";
import { axisChart, gaugeChart, pieChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { caseDrill, defectDrill } from "../../components/drills";
import { fmtInt, fmtMinutes, fmtPct } from "../../utils/format";
import { monthOf } from "../../utils/date";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

export function TestingModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const k = useMemo(() => testKpis(data, F), [data, F]);
  const cases = useMemo(() => caseTrend(data, { ...F, start: "2025-08-01" }), [data, F]);
  const priorities = useMemo(() => casePriorityTrend(data, { ...F, start: "2025-08-01" }), [data, F]);
  const dist = useMemo(() => defectStatusSeverity(data, F), [data, F]);
  const offices = useMemo(() => officeDefectDist(data, F), [data, F]);
  const top10 = useMemo(() => systemDefectTop(data, F, 10), [data, F]);
  const runs = useMemo(() => testRunTrend(data, F), [data, F]);

  return (
    <div>
      <div className="page-title">测试模块</div>
      <div className="page-desc">数据来源：测试平台 · 缺陷按创建时间落在统计周期计；用例总数为截至周期末存量</div>

      <KpiRow>
        <KpiCard label="用例总数" value={fmtInt(k.totalCases)} sub={`截至 ${F.end} 存量`} />
        <KpiCard label="本月新增用例" value={fmtInt(k.newCasesThisMonth)} sub="按创建时间" />
        <KpiCard
          label="缺陷总数"
          value={fmtInt(k.totalDefects)}
          upIsGood={false}
          onClick={() => openDrill(defectDrill(data, "缺陷清单", defectsOf(data, F)))}
        />
        <KpiCard label="缺陷解决率" value={fmtPct(k.resolveRate)} specId="test.resolveRate" rawValue={k.resolveRate} sub={`已解决 ${fmtInt(k.resolvedDefects)}`} />
        <KpiCard label="用例通过率" value={fmtPct(k.passRate)} specId="test.passRate" rawValue={k.passRate} sub={`异常率 ${fmtPct(k.failRate)}`} />
        <KpiCard label="单轮测试完成时间" value={fmtMinutes(k.avgRoundMin)} sub="触发 → 报告生成" />
      </KpiRow>

      <SectionTitle title="用例" />
      <ChartGrid cols={2}>
        <ChartCard
          title="用例新增月度趋势（近 13 个月）"
          height={250}
          option={axisChart({
            categories: cases.labels.map(shortMonth),
            series: [{ name: "新增用例", data: cases.values, color: C.info }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.dataIndex === undefined) return;
              const month = cases.labels[p.dataIndex];
              const list = casesOf(data, F).filter((c) => monthOf(c.createdAt) === month);
              openDrill(caseDrill(data, `${month} 新增用例清单`, list));
            },
          }}
          drillHint="点击月份 → 用例清单"
        />
        <ChartCard
          title="月度用例创建与优先级分布"
          height={250}
          option={axisChart({
            categories: priorities.labels.map(shortMonth),
            stacked: true,
            series: priorities.series.map((s, i) => ({ name: s.name, data: s.data, color: [C.bad, C.warn, C.info, C.neutral][i] })),
          })}
        />
      </ChartGrid>

      <SectionTitle title="缺陷" />
      <ChartGrid cols={3}>
        <ChartCard
          title="缺陷状态 × 严重程度"
          height={260}
          option={axisChart({
            categories: [...dist.severities],
            stacked: true,
            series: dist.series.map((s, i) => ({ name: s.name, data: s.data, color: [C.info, C.warn, C.good, "#98a2b3", C.bad][i] })),
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const list = defectsOf(data, F).filter((d) => d.severity === p.name && (!p.seriesName || d.status === p.seriesName));
              openDrill(defectDrill(data, `缺陷清单（${p.seriesName} · ${p.name}）`, list));
            },
          }}
          drillHint="点击色块 → 缺陷清单"
        />
        <ChartCard title="缺陷状态占比" height={260} option={pieChart({ donut: true, data: dist.byStatus.map((x, i) => ({ ...x, color: [C.info, C.warn, C.good, "#98a2b3", C.bad][i] })) })} />
        <ChartCard
          title="处室缺陷分布"
          height={260}
          option={axisChart({
            categories: offices.map((o) => o.name),
            horizontal: true,
            series: [{ name: "缺陷数", data: offices.map((o) => o.count), color: C.warn, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = offices.find((x) => x.name === p.name);
              if (row) openDrill(defectDrill(data, `${row.name} 缺陷清单`, defectsOf(data, { ...F, officeId: row.officeId, systemId: undefined })));
            },
          }}
          drillHint="点击处室 → 缺陷清单"
        />
      </ChartGrid>
      <ChartGrid cols={3}>
        <ChartCard
          title="系统缺陷 TOP10"
          height={260}
          option={axisChart({
            categories: top10.map((s) => s.name),
            horizontal: true,
            series: [{ name: "缺陷数", data: top10.map((s) => s.count), color: C.bad, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = top10.find((x) => x.name === p.name);
              if (row) openDrill(defectDrill(data, `${row.name} 缺陷清单`, defectsOf(data, { ...F, systemId: row.systemId })));
            },
          }}
          drillHint="点击系统 → 缺陷清单"
        />
        <ChartCard
          title="用例通过率 / 异常率趋势"
          subtitle="自动化执行轮次口径"
          height={260}
          option={axisChart({
            categories: runs.labels.map(shortMonth),
            series: [
              { name: "通过率", data: runs.passRate.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good },
              { name: "异常率", data: runs.passRate.map((v) => (v === null ? null : Math.round((100 - v) * 10) / 10)), type: "line", color: C.bad },
            ],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
        />
        <ChartCard
          title="单轮测试完成时间趋势"
          height={260}
          option={axisChart({
            categories: runs.labels.map(shortMonth),
            series: [{ name: "单轮耗时", data: runs.duration, color: C.purple }],
            yName: "分钟",
          })}
        />
      </ChartGrid>
      <ChartGrid cols={1}>
        <ChartCard
          title="通过率仪表（当前窗口）"
          height={220}
          option={gaugeChart({ value: k.passRate, name: "用例通过率", target: 92 })}
        />
      </ChartGrid>
    </div>
  );
}
