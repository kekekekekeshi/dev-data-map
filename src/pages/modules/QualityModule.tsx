/** 代码质检模块详情页（SonarQube 口径）：12 个指标 + int/npd 分支切换 */
import { useMemo, useState } from "react";
import { Segmented, Table } from "antd";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { issueDistribution, qualityKpis, qualityTrend, scanLocBySystem, systemQualityRows, type QualityBranch } from "../../metrics/quality";
import { axisChart, pieChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, GateTag, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { issueDrill } from "../../components/drills";
import { fmtInt, fmtNum, fmtPct } from "../../utils/format";

type ClickParams = { name?: string };

export function QualityModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const [branch, setBranch] = useState<QualityBranch>("int");

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const k = useMemo(() => qualityKpis(data, F, branch), [data, F, branch]);
  const rows = useMemo(() => systemQualityRows(data, F, branch), [data, F, branch]);
  const dist = useMemo(() => issueDistribution(data, F, branch), [data, F, branch]);
  const trend = useMemo(() => qualityTrend(data, F, branch), [data, F, branch]);
  const loc = useMemo(() => scanLocBySystem(data, F).slice(0, 14), [data, F]);
  const perKloc = useMemo(() => rows.slice(0, 14), [rows]);

  return (
    <div>
      <div className="page-title">代码质检模块</div>
      <div className="page-desc">数据来源：代码扫描平台（SonarQube 口径）· 时点指标取 {F.end} 前最新周快照 · 窗口指标按 {F.start} ~ {F.end} 累计</div>

      <SectionTitle
        title="核心指标"
        extra={<Segmented size="small" value={branch} onChange={(v) => setBranch(v as QualityBranch)} options={[{ label: "int 分支", value: "int" }, { label: "npd 分支", value: "npd" }]} />}
      />
      <KpiRow>
        <KpiCard label="扫描代码量" value={`${fmtNum(k.loc / 10000, 0)} 万行`} sub={`新增代码 ${fmtInt(k.newLoc)} 行（窗口累计）`} />
        <KpiCard label="问题总量" value={fmtInt(k.issues)} sub={`新代码问题 ${fmtInt(k.newIssues)} 个`} upIsGood={false} />
        <KpiCard label="千行代码问题率" value={fmtNum(k.issuePerKloc, 1)} specId="quality.issuePerKloc" rawValue={k.issuePerKloc} />
        <KpiCard label="问题修复率" value={fmtPct(k.fixRate)} specId="quality.fixRate" rawValue={k.fixRate} sub={`窗口内修复 ${fmtInt(k.fixed)} 个`} />
        <KpiCard label="技术债务比率" value={fmtPct(k.debtRatio)} specId="quality.debtRatio" rawValue={k.debtRatio} sub={`预估 ${fmtInt(k.techDebtHours)} 小时`} />
        <KpiCard label="质量阈失败系统" value={`${k.gateFailed}/${k.gateTotal}`} upIsGood={false} sub="int 分支门禁状态" />
      </KpiRow>
      <KpiRow cols={4}>
        <KpiCard label="代码覆盖率（行）" value={fmtPct(k.coverageLine)} specId="quality.coverage" rawValue={k.coverageLine} sub="按代码行加权" />
        <KpiCard label="代码重复率" value={fmtPct(k.duplication)} specId="quality.duplication" rawValue={k.duplication} />
        <KpiCard label="新增代码行数" value={fmtInt(k.newLoc)} sub="新代码周期口径" />
        <KpiCard label="安全热点审查率" value={fmtPct(k.hotspotReviewRate)} sub="已审查 ÷ 热点总数" />
      </KpiRow>

      <SectionTitle title="系统对比" desc="点击行 → 质检问题清单（规则 / 文件:行 / 严重度）" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          dataSource={rows}
          rowKey="systemId"
          pagination={{ pageSize: 12, size: "small" }}
          onRow={(row) => ({ onClick: () => openDrill(issueDrill(data, `${row.name} 质检问题清单`, row.snapshot)), className: "clickable-row" })}
          columns={[
            { title: "系统", dataIndex: "name", width: 120 },
            { title: "质量阈", dataIndex: "gatePassed", width: 80, render: (v: boolean) => <GateTag passed={v} /> },
            { title: "代码行", dataIndex: "loc", align: "right", render: (v: number) => fmtInt(v), sorter: (a, b) => a.loc - b.loc },
            { title: "问题数", dataIndex: "issues", align: "right", sorter: (a, b) => a.issues - b.issues },
            {
              title: "千行问题率",
              dataIndex: "issuePerKloc",
              align: "right",
              render: (v: number) => <span style={{ color: v > 5 ? C.bad : undefined, fontWeight: v > 5 ? 600 : 400 }}>{fmtNum(v, 1)}</span>,
              sorter: (a, b) => a.issuePerKloc - b.issuePerKloc,
              defaultSortOrder: "descend",
            },
            { title: "Bug", dataIndex: "bug", align: "right" },
            { title: "漏洞", dataIndex: "vuln", align: "right" },
            { title: "坏味道", dataIndex: "smell", align: "right", render: (v: number) => fmtInt(v) },
            { title: "覆盖率", dataIndex: "coverageLine", align: "right", render: (v: number) => <span style={{ color: v < 40 ? C.warn : undefined }}>{fmtPct(v)}</span> },
            { title: "重复率", dataIndex: "duplication", align: "right", render: (v: number) => fmtPct(v) },
            { title: "债务比率", dataIndex: "debtRatio", align: "right", render: (v: number) => fmtPct(v) },
            { title: "热点审查率", dataIndex: "hotspotReviewRate", align: "right", render: (v: number | null) => fmtPct(v) },
          ]}
        />
      </div>

      <SectionTitle title="问题分布与趋势" />
      <ChartGrid cols={3}>
        <ChartCard title="问题类型分布" subtitle="Bug / 漏洞 / 坏味道" height={250} option={pieChart({ donut: true, data: dist.byType.map((x, i) => ({ ...x, color: [C.bad, C.purple, C.warn][i] })) })} />
        <ChartCard title="问题严重等级分布" height={250} option={pieChart({ donut: true, data: dist.bySeverity.map((x, i) => ({ ...x, color: [C.bad, "#ff7a45", C.warn, C.neutral][i] })) })} />
        <ChartCard
          title="千行问题率与覆盖率周度趋势"
          height={250}
          option={axisChart({
            categories: trend.labels.map((l) => l.slice(5)),
            series: [
              { name: "千行问题率", data: trend.density, type: "line", color: C.bad },
              { name: "覆盖率", data: trend.coverage, type: "line", color: C.good, yAxisIndex: 1 },
            ],
            yName: "个/千行",
            y2Name: "%",
          })}
        />
      </ChartGrid>
      <ChartGrid cols={3}>
        <ChartCard
          title="扫描代码量 TOP（int vs npd）"
          height={260}
          option={axisChart({
            categories: loc.map((s) => s.name),
            horizontal: true,
            series: [
              { name: "int", data: loc.map((s) => s.int), color: C.info },
              { name: "npd", data: loc.map((s) => s.npd), color: C.cyan },
            ],
          })}
        />
        <ChartCard
          title="千行问题率 TOP（按系统）"
          height={260}
          option={axisChart({
            categories: perKloc.map((s) => s.name),
            horizontal: true,
            series: [{ name: "千行问题率", data: perKloc.map((s) => Math.round(s.issuePerKloc * 10) / 10), color: C.warn, showValues: true }],
            markLine: { value: 5, label: "目标 ≤5", color: C.bad },
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = perKloc.find((x) => x.name === p.name);
              if (row) openDrill(issueDrill(data, `${row.name} 质检问题清单`, row.snapshot));
            },
          }}
          drillHint="点击系统 → 问题清单"
        />
        <ChartCard
          title="新增代码与新问题周度趋势"
          height={260}
          option={axisChart({
            categories: trend.labels.map((l) => l.slice(5)),
            series: [
              { name: "新增代码行", data: trend.newLoc, color: "#c3ccd9" },
              { name: "新代码问题数", data: trend.newIssues, type: "line", color: C.bad, yAxisIndex: 1 },
            ],
            yName: "行",
            y2Name: "个",
          })}
        />
      </ChartGrid>
    </div>
  );
}
