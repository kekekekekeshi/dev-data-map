/** 全链路监控模块详情页：告警数量 + 健康度 */
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import { alertKpis, alertTrend, alertsBySystem, healthMatrix, healthTrend } from "../../metrics/monitor";
import { axisChart, heatmap, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { alertDrill } from "../../components/drills";
import { fmtInt, fmtNum } from "../../utils/format";
import { diffDays } from "../../utils/date";

type ClickParams = { name?: string };

export function MonitorModule() {
  const data = getMockData();
  const navigate = useNavigate();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const k = useMemo(() => alertKpis(data, F), [data, F]);
  const trend = useMemo(() => alertTrend(data, F), [data, F]);
  const top = useMemo(() => alertsBySystem(data, F, 12), [data, F]);
  const matrixBy = diffDays(F.start, F.end) <= 95 ? "week" : "month";
  const matrix = useMemo(() => healthMatrix(data, F, matrixBy), [data, F, matrixBy]);
  const health = useMemo(() => healthTrend(data, F), [data, F]);

  return (
    <div>
      <div className="page-title">全链路监控模块</div>
      <div className="page-desc">数据来源：统一告警监控平台 · 健康度为运维综合算法评分（0-100）</div>

      <KpiRow cols={5}>
        <KpiCard label="告警总量" value={fmtInt(k.total)} upIsGood={false} />
        <KpiCard label="严重告警" value={fmtInt(k.critical)} upIsGood={false} />
        <KpiCard label="重要告警" value={fmtInt(k.major)} upIsGood={false} />
        <KpiCard label="一般告警" value={fmtInt(k.minor)} upIsGood={false} />
        <KpiCard label="平均健康度" value={fmtNum(k.avgHealth, 1)} specId="monitor.health" rawValue={k.avgHealth} />
      </KpiRow>

      <SectionTitle title="告警" />
      <ChartGrid cols={2}>
        <ChartCard
          title="告警数量趋势（分级）"
          height={260}
          option={axisChart({
            categories: trend.labels.map(shortMonth),
            stacked: true,
            series: [
              { name: "严重", data: trend.critical, color: C.bad },
              { name: "重要", data: trend.major, color: C.warn },
              { name: "一般", data: trend.minor, color: "#c3ccd9" },
            ],
          })}
        />
        <ChartCard
          title="各系统告警数量 TOP"
          height={260}
          option={axisChart({
            categories: top.map((t) => t.name),
            horizontal: true,
            stacked: true,
            series: [
              { name: "严重", data: top.map((t) => t.critical), color: C.bad },
              { name: "重要", data: top.map((t) => t.major), color: C.warn },
              { name: "一般", data: top.map((t) => t.minor), color: "#c3ccd9" },
            ],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = top.find((x) => x.name === p.name);
              if (!row) return;
              const rows = data.alertHealth.filter((a) => a.systemId === row.systemId && a.date >= F.start && a.date <= F.end);
              openDrill(alertDrill(data, `${row.name} 告警明细`, rows, "时间 / 级别 / 监控项 / 持续时长"));
            },
          }}
          drillHint="点击系统 → 告警明细"
        />
      </ChartGrid>

      <SectionTitle title="健康度" desc="点击色块 → 系统画像" />
      <ChartGrid cols={1}>
        <ChartCard
          title={`系统健康度矩阵（系统 × ${matrixBy === "week" ? "周" : "月"}）`}
          height={Math.max(320, matrix.systems.length * 16 + 90)}
          option={heatmap({
            xLabels: matrix.buckets.map(shortMonth),
            yLabels: matrix.systems,
            cells: matrix.cells,
            min: 60,
            max: 100,
          })}
          onEvents={{
            click: (params) => {
              const p = params as { value?: [number, number, number] };
              if (!p.value) return;
              const systemId = matrix.systemIds[p.value[1]];
              if (systemId) navigate(`/detail/system/${systemId}`);
            },
          }}
        />
      </ChartGrid>
      <ChartGrid cols={1}>
        <ChartCard
          title="健康度均分趋势"
          height={220}
          option={axisChart({
            categories: health.labels.map(shortMonth),
            series: [{ name: "健康度", data: health.values, type: "line", color: C.cyan, area: true }],
            markLine: { value: 85, label: "目标 85", color: C.warn },
            yMax: 100,
          })}
        />
      </ChartGrid>
    </div>
  );
}
