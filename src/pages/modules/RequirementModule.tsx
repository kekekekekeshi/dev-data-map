/** 需求模块详情页：9 个指标全集 + 维度切换（需求部门/开发处室/所属系统） */
import { useMemo, useState } from "react";
import { Segmented } from "antd";
import { getMockData } from "../../mock";
import { DEMAND_DEPTS } from "../../mock/catalog";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  AGE_BUCKETS,
  avgLeadDays,
  backlogBuckets,
  backlogList,
  backlogMatrix,
  backlogOf,
  defectRateStats,
  defectRateTrend,
  leadTrend,
  mainProgress,
  monthlyReqTrend,
  monthReqList,
  onTimeStats,
  onTimeTrend,
  overdueList,
  releaseDefects,
  stageDistribution,
  stageDurationTrend,
  stageList,
} from "../../metrics/requirement";
import { axisChart, funnelChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { backlogDrill, defectDrill, reqDrill } from "../../components/drills";
import { fmtDays, fmtInt, fmtNum, fmtPct } from "../../utils/format";
import { monthOf } from "../../utils/date";
import type { ReqStage } from "../../types";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };
type Dim = "office" | "demandDept" | "system";

export function RequirementModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const [dim, setDim] = useState<Dim>("office");

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);

  const kpis = useMemo(
    () => ({
      onTime: onTimeStats(data, F),
      defect: defectRateStats(data, F),
      backlog: backlogOf(data, F).length,
      lead: avgLeadDays(data, F),
    }),
    [data, F],
  );

  /** 维度分组行：按期率对比 */
  const dimRows = useMemo(() => {
    if (dim === "office") {
      return data.offices.map((o) => ({ id: o.officeId, name: o.officeName, f: { ...F, officeId: o.officeId, systemId: undefined } as MetricFilter }));
    }
    if (dim === "system") {
      return data.systems
        .filter((s) => !F.officeId || s.officeId === F.officeId)
        .map((s) => ({ id: s.systemId, name: s.systemName, f: { ...F, systemId: s.systemId } as MetricFilter }));
    }
    return DEMAND_DEPTS.map((d) => ({ id: d, name: d, f: { ...F, demandDept: d } as MetricFilter }));
  }, [data, F, dim]);

  const onTimeByDim = useMemo(
    () =>
      dimRows
        .map((r) => ({ ...r, stats: onTimeStats(data, r.f) }))
        .filter((r) => r.stats.planned > 0)
        .sort((a, b) => (b.stats.rate ?? 0) - (a.stats.rate ?? 0)),
    [data, dimRows],
  );

  const trendOnTime = useMemo(() => onTimeTrend(data, { ...F, granularity: "month" }), [data, F]);
  const trendDefect = useMemo(() => defectRateTrend(data, { ...F, granularity: "month" }), [data, F]);
  const buckets = useMemo(() => backlogBuckets(data, F), [data, F]);
  const backlogByOffice = useMemo(() => backlogMatrix(data, F, F.officeId ? "system" : "office"), [data, F]);
  const monthly = useMemo(() => monthlyReqTrend(data, F), [data, F]);
  const stages = useMemo(() => stageDistribution(data, F), [data, F]);
  const progress = useMemo(() => mainProgress(data, F, dim === "demandDept" ? "demandDept" : "office"), [data, F, dim]);
  const lead = useMemo(() => leadTrend(data, { ...F, granularity: "month" }), [data, F]);
  const stageTrendReleased = useMemo(() => stageDurationTrend(data, F, "released"), [data, F]);
  const stageTrendInflight = useMemo(() => stageDurationTrend(data, F, "inflight"), [data, F]);

  const bucketColors = [C.good, C.info, C.neutral, C.warn, C.bad];

  return (
    <div>
      <div className="page-title">需求模块（业务需求管理）</div>
      <div className="page-desc">数据来源：研发平台、回音壁 · 环节模型：接收→分析→排期→开发→INT测试→UAT→待上线→已上线</div>

      <KpiRow cols={4}>
        <KpiCard
          label="需求按期完成率"
          value={fmtPct(kpis.onTime.rate)}
          specId="req.onTimeRate"
          rawValue={kpis.onTime.rate}
          sub={`计划 ${fmtInt(kpis.onTime.planned)} · 按期 ${fmtInt(kpis.onTime.onTime)}`}
          onClick={() => openDrill(reqDrill(data, "逾期需求清单", overdueList(data, F)))}
        />
        <KpiCard
          label="上线需求缺陷率"
          value={`${fmtNum(kpis.defect.rate, 2)} 件/需求`}
          specId="req.defectRate"
          rawValue={kpis.defect.rate}
          sub={`上线 ${fmtInt(kpis.defect.released)} 项 · 缺陷 ${fmtInt(kpis.defect.defects)} 件（14 天窗口）`}
          onClick={() => openDrill(defectDrill(data, "上线版本缺陷清单", releaseDefects(data, F)))}
        />
        <KpiCard
          label="积压需求总数"
          value={fmtInt(kpis.backlog)}
          specId="req.backlog"
          rawValue={kpis.backlog}
          sub="未上线子需求"
          onClick={() => openDrill(backlogDrill(data, "积压需求清单", backlogList(data, F)))}
        />
        <KpiCard label="需求平均处理周期" value={fmtDays(kpis.lead)} specId="req.leadDays" rawValue={kpis.lead} sub="已完成需求：提出 → 上线" />
      </KpiRow>

      <SectionTitle
        title="按期完成率"
        desc="口径：按计划完成 INT 测试 ÷ 当期计划完成 INT 测试"
        extra={<Segmented size="small" value={dim} onChange={(v) => setDim(v as Dim)} options={[{ label: "按处室", value: "office" }, { label: "按需求部门", value: "demandDept" }, { label: "按系统", value: "system" }]} />}
      />
      <ChartGrid cols={2}>
        <ChartCard
          title="按期完成率月度趋势"
          height={260}
          option={axisChart({
            categories: trendOnTime.labels.map(shortMonth),
            series: [{ name: "按期率", data: trendOnTime.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info }],
            markLine: { value: 85, label: "目标 85%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
        />
        <ChartCard
          title={`按期完成率对比（${dim === "office" ? "处室" : dim === "system" ? "系统" : "需求部门"}）`}
          height={260}
          option={axisChart({
            categories: onTimeByDim.map((r) => r.name),
            horizontal: true,
            series: [{ name: "按期率", data: onTimeByDim.map((r) => (r.stats.rate === null ? null : Math.round(r.stats.rate * 10) / 10)), color: C.info, showValues: true }],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            markLine: { value: 85, label: "目标", color: C.warn },
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = onTimeByDim.find((x) => x.name === p.name);
              if (row) openDrill(reqDrill(data, `${row.name} 逾期需求清单`, overdueList(data, row.f)));
            },
          }}
          drillHint="点击条形 → 逾期需求清单（需求号 / 计划与实际完成 / 逾期天数 / 负责人）"
        />
      </ChartGrid>

      <SectionTitle title="积压监测与月度趋势" />
      <ChartGrid cols={3}>
        <ChartCard
          title="积压账龄分布"
          subtitle="未上线子需求按未处理时间分段"
          height={260}
          option={axisChart({
            categories: buckets.map((b) => b.label),
            series: [{ name: "需求数", data: buckets.map((b) => b.count), color: C.warn, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const b = buckets.find((x) => x.label === p.name);
              if (b) openDrill(backlogDrill(data, `积压需求清单（${b.label}）`, backlogList(data, F, b.key)));
            },
          }}
          drillHint="点击账龄段 → 积压清单"
        />
        <ChartCard
          title={`积压分布（${F.officeId ? "按系统" : "按处室"} × 账龄）`}
          height={260}
          option={axisChart({
            categories: backlogByOffice.map((r) => r.name),
            horizontal: true,
            stacked: true,
            series: AGE_BUCKETS.map((b, i) => ({ name: b.label, data: backlogByOffice.map((r) => r.buckets[i]), color: bucketColors[i] })),
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = backlogByOffice.find((x) => x.name === p.name);
              const b = AGE_BUCKETS.find((x) => x.label === p.seriesName);
              if (!row) return;
              const scoped = F.officeId ? { ...F, systemId: row.id } : { ...F, officeId: row.id };
              openDrill(backlogDrill(data, `${row.name} 积压清单（${b?.label ?? "全部"}）`, backlogList(data, scoped, b?.key)));
            },
          }}
          drillHint="点击色段 → 积压清单"
        />
        <ChartCard
          title="需求数量月度趋势"
          subtitle="新增 / 上线（柱），在途（线）"
          height={260}
          option={axisChart({
            categories: monthly.labels.map(shortMonth),
            series: [
              { name: "新增", data: monthly.added, color: C.info },
              { name: "上线", data: monthly.released, color: C.good },
              { name: "在途", data: monthly.inflight, type: "line", color: C.warn },
            ],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.dataIndex === undefined) return;
              const month = monthly.labels[p.dataIndex];
              const kind = p.seriesName === "上线" ? "released" : p.seriesName === "在途" ? "inflight" : "added";
              openDrill(reqDrill(data, `${month} ${p.seriesName}需求清单`, monthReqList(data, F, month, kind)));
            },
          }}
          drillHint="点击 → 当月需求清单"
        />
      </ChartGrid>

      <SectionTitle title="整体进展与规模" />
      <ChartGrid cols={2}>
        <ChartCard
          title="需求整体进展（环节分布）"
          subtitle="全量实施需求当前所处环节"
          height={280}
          option={funnelChart({ data: stages.filter((s) => s.stage !== "已上线").map((s) => ({ name: s.stage, value: s.count })) })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.name) openDrill(reqDrill(data, `「${p.name}」环节需求清单`, stageList(data, F, p.name as ReqStage)));
            },
          }}
          drillHint="点击环节 → 需求清单"
        />
        <ChartCard
          title={`需求规模与进度（${dim === "demandDept" ? "按需求部门" : "按处室"}）`}
          subtitle="主需求拆解口径 · 完成率 = 已完成 ÷ 规模"
          height={280}
          option={axisChart({
            categories: progress.map((p) => p.name),
            horizontal: true,
            stacked: true,
            series: [
              { name: "已完成", data: progress.map((p) => p.done), color: C.good },
              { name: "未完成", data: progress.map((p) => p.total - p.done), color: "#c3ccd9" },
            ],
          })}
        />
      </ChartGrid>

      <SectionTitle title="耗时监测" desc="按环节完成月份归组的平均耗时（天）" />
      <ChartGrid cols={2}>
        <ChartCard
          title="已上线需求各环节耗时趋势"
          height={260}
          option={axisChart({
            categories: stageTrendReleased.labels.map(shortMonth),
            series: stageTrendReleased.series.map((s) => ({ name: s.name, data: s.data, type: "line" as const })),
            yName: "天",
          })}
        />
        <ChartCard
          title="在途需求各环节耗时趋势"
          height={260}
          option={axisChart({
            categories: stageTrendInflight.labels.map(shortMonth),
            series: stageTrendInflight.series.map((s) => ({ name: s.name, data: s.data, type: "line" as const })),
            yName: "天",
          })}
        />
      </ChartGrid>

      <ChartGrid cols={2}>
        <ChartCard
          title="需求平均处理周期趋势"
          subtitle="按上线月份归组：提出 → 上线平均天数"
          height={240}
          option={axisChart({
            categories: lead.labels.map(shortMonth),
            series: [{ name: "平均周期", data: lead.values.map((v) => (v === null ? null : Math.round(v))), type: "line", color: C.purple, area: true }],
            yName: "天",
          })}
        />
        <ChartCard
          title="上线需求缺陷率趋势"
          subtitle="缺陷 ÷ 上线需求（14 天窗口）"
          height={240}
          option={axisChart({
            categories: trendDefect.labels.map(shortMonth),
            series: [{ name: "缺陷率", data: trendDefect.rates.map((r) => (r === null ? null : Math.round(r * 100) / 100)), type: "line", color: C.bad }],
            markLine: { value: 0.5, label: "目标 ≤0.5", color: C.warn },
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              if (p.dataIndex === undefined) return;
              const month = trendDefect.labels[p.dataIndex];
              openDrill(defectDrill(data, `${month} 上线版本缺陷清单`, releaseDefects(data, F).filter((d) => monthOf(d.createdAt) === month)));
            },
          }}
          drillHint="点击月份 → 缺陷清单"
        />
      </ChartGrid>
    </div>
  );
}
