/** 回音壁模块详情页：7 个指标 */
import { useMemo } from "react";
import { Table } from "antd";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  cumulativeTrend,
  echoKpis,
  officeTicketRows,
  responseTrend,
  systemTicketRows,
  ticketsOf,
  timeoutTickets,
  TICKET_TIMEOUT_HOURS,
} from "../../metrics/echo";
import { axisChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { ticketDrill } from "../../components/drills";
import { fmtHours, fmtInt, fmtPct } from "../../utils/format";
import { prevRange } from "../../utils/date";

type ClickParams = { name?: string; seriesName?: string };

export function EchoModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const PREV: MetricFilter = useMemo(() => ({ ...prevRange(F.start, F.end), granularity: F.granularity }), [F]);

  const k = useMemo(() => echoKpis(data, F), [data, F]);
  const kPrev = useMemo(() => echoKpis(data, PREV), [data, PREV]);
  const cumulative = useMemo(() => cumulativeTrend(data, F), [data, F]);
  const response = useMemo(() => responseTrend(data, F), [data, F]);
  const systems = useMemo(() => systemTicketRows(data, F).slice(0, 14), [data, F]);
  const offices = useMemo(() => officeTicketRows(data, F), [data, F]);

  return (
    <div>
      <div className="page-title">回音壁模块</div>
      <div className="page-desc">数据来源：回音壁平台 · 超时口径：解决时长超过 {TICKET_TIMEOUT_HOURS} 小时 · 处室时效为所辖系统加权平均（Σ时长 ÷ Σ单量）</div>

      <KpiRow>
        <KpiCard label="累计处理问题件数" value={fmtInt(k.cumulative)} sub={`平台累计承接（截至 ${F.end}）`} />
        <KpiCard label="周期内工单量" value={fmtInt(k.tickets)} delta={kPrev.tickets ? ((k.tickets - kPrev.tickets) / kPrev.tickets) * 100 : null} deltaKind="pct" />
        <KpiCard
          label="平均响应时效"
          value={fmtHours(k.avgResponseHours)}
          specId="echo.responseHours"
          rawValue={k.avgResponseHours}
          delta={k.avgResponseHours !== null && kPrev.avgResponseHours !== null ? k.avgResponseHours - kPrev.avgResponseHours : null}
          deltaKind="abs"
          upIsGood={false}
        />
        <KpiCard label="平均解决时长" value={fmtHours(k.avgResolveHours)} sub="创建 → 解决" />
        <KpiCard
          label="超时工单占比"
          value={fmtPct(k.timeoutRate)}
          specId="echo.timeoutRate"
          rawValue={k.timeoutRate}
          sub={`超时 ${fmtInt(k.timeoutCount)} 单`}
          onClick={() => openDrill(ticketDrill(data, "超时工单清单", timeoutTickets(data, F)))}
        />
        <KpiCard label="未响应工单" value={fmtInt(k.unresponded)} upIsGood={false} sub="等待首次响应" />
      </KpiRow>

      <SectionTitle title="总量与时效趋势" />
      <ChartGrid cols={2}>
        <ChartCard
          title="累计处理问题件数"
          subtitle="含窗口前存量的累计承接"
          height={250}
          option={axisChart({
            categories: cumulative.labels.map(shortMonth),
            series: [{ name: "累计工单", data: cumulative.values, type: "line", color: C.info, area: true }],
          })}
        />
        <ChartCard
          title="平均响应时效趋势"
          subtitle="Σ(首响 − 创建) ÷ 已响应工单数"
          height={250}
          option={axisChart({
            categories: response.labels.map(shortMonth),
            series: [{ name: "平均首响", data: response.values, type: "line", color: C.warn }],
            yName: "小时",
            markLine: { value: 4, label: "目标 ≤4h", color: C.bad },
          })}
        />
      </ChartGrid>

      <SectionTitle title="系统与处室分布" />
      <ChartGrid cols={2}>
        <ChartCard
          title="各系统工单量与响应时效 TOP"
          subtitle="柱：单量；线：平均首响"
          height={280}
          option={axisChart({
            categories: systems.map((s) => s.name),
            series: [
              { name: "工单量", data: systems.map((s) => s.tickets), color: C.info },
              { name: "平均首响(h)", data: systems.map((s) => (s.avgResponseHours === null ? null : Math.round(s.avgResponseHours * 10) / 10)), type: "line", color: C.bad, yAxisIndex: 1 },
            ],
            rotateLabels: 30,
            yName: "单",
            y2Name: "小时",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = systems.find((x) => x.name === p.name);
              if (row) openDrill(ticketDrill(data, `${row.name} 工单清单`, ticketsOf(data, { ...F, systemId: row.systemId })));
            },
          }}
          drillHint="点击系统 → 工单清单（创建/首响/解决/是否超时/处理人）"
        />
        <ChartCard
          title="各处室超时分布"
          subtitle={`超时 = 解决时长 > ${TICKET_TIMEOUT_HOURS}h`}
          height={280}
          option={axisChart({
            categories: offices.map((o) => o.name),
            stacked: true,
            series: [
              { name: "超时", data: offices.map((o) => o.timeoutCount), color: C.bad },
              { name: "正常", data: offices.map((o) => o.resolved - o.timeoutCount), color: C.good },
            ],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = offices.find((x) => x.name === p.name);
              if (!row) return;
              const list = p.seriesName === "超时" ? timeoutTickets(data, { ...F, officeId: row.officeId, systemId: undefined }) : ticketsOf(data, { ...F, officeId: row.officeId, systemId: undefined });
              openDrill(ticketDrill(data, `${row.name} ${p.seriesName === "超时" ? "超时" : ""}工单清单`, list));
            },
          }}
          drillHint="点击色段 → 工单清单"
        />
      </ChartGrid>

      <SectionTitle title="处室所辖系统聚合" desc="加权口径：Σ响应时长 ÷ Σ已响应单量" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          dataSource={offices}
          rowKey="officeId"
          pagination={false}
          columns={[
            { title: "处室", dataIndex: "name", width: 120 },
            { title: "所辖系统单数量", dataIndex: "tickets", align: "right", sorter: (a, b) => a.tickets - b.tickets, defaultSortOrder: "descend" },
            { title: "平均响应时效", dataIndex: "avgResponseHours", align: "right", render: (v: number | null) => fmtHours(v), sorter: (a, b) => (a.avgResponseHours ?? 0) - (b.avgResponseHours ?? 0) },
            { title: "已解决", dataIndex: "resolved", align: "right" },
            { title: "超时单量", dataIndex: "timeoutCount", align: "right" },
            {
              title: "超时占比",
              dataIndex: "timeoutRate",
              align: "right",
              render: (v: number | null) => <span style={{ color: v !== null && v > 10 ? C.bad : undefined }}>{fmtPct(v)}</span>,
              sorter: (a, b) => (a.timeoutRate ?? 0) - (b.timeoutRate ?? 0),
            },
          ]}
        />
      </div>
    </div>
  );
}
