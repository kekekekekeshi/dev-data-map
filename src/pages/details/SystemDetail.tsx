/** 系统画像：质量 + 流水线 + 工单 + 告警健康度 + 版本 */
import { useMemo } from "react";
import { Button, Result, Table, Tag } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import { issueTotal, latestSnapshots, qualityTrend } from "../../metrics/quality";
import { successTrend } from "../../metrics/pipeline";
import { echoKpis, responseTrend, ticketsOf } from "../../metrics/echo";
import { alertKpis, alertTrend, healthTrend } from "../../metrics/monitor";
import { axisChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, GateTag, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore } from "../../store/app";
import { issueDrill, ticketDrill } from "../../components/drills";
import { fmtHours, fmtInt, fmtNum, fmtPct } from "../../utils/format";

export function SystemDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);

  const system = data.systems.find((s) => s.systemId === id);
  const F: MetricFilter = useMemo(() => ({ start: filter.start, end: filter.end, granularity: filter.granularity, systemId: id }), [filter, id]);

  const snap = useMemo(() => (system ? latestSnapshots(data, F, "int")[0] : undefined), [data, F, system]);
  const qTrend = useMemo(() => (system ? qualityTrend(data, { ...F, start: "2025-08-01" }, "int") : null), [data, F, system]);
  const pipe = useMemo(() => (system ? successTrend(data, F) : null), [data, F, system]);
  const echo = useMemo(() => (system ? echoKpis(data, F) : null), [data, F, system]);
  const resp = useMemo(() => (system ? responseTrend(data, F) : null), [data, F, system]);
  const alerts = useMemo(() => (system ? alertKpis(data, F) : null), [data, F, system]);
  const aTrend = useMemo(() => (system ? alertTrend(data, F) : null), [data, F, system]);
  const health = useMemo(() => (system ? healthTrend(data, F) : null), [data, F, system]);
  const releases = useMemo(() => (system ? data.releases.filter((r) => r.systemId === system.systemId).slice(-8).reverse() : []), [data, system]);

  if (!system) {
    return <Result status="404" title="系统不存在" extra={<Button onClick={() => navigate(-1)}>返回</Button>} />;
  }

  const office = data.offices.find((o) => o.officeId === system.officeId);

  return (
    <div>
      <div className="page-title">
        系统画像 · {system.systemName} <Tag color={system.criticality === "核心" ? "red" : system.criticality === "重要" ? "orange" : "default"}>{system.criticality}</Tag>
      </div>
      <div className="page-desc">
        {office?.officeName} · 技术栈 {system.techStack} ｜ {F.start} ~ {F.end}
      </div>

      <KpiRow>
        <KpiCard
          label="质量阈状态"
          value={snap ? (snap.gatePassed ? "通过" : "失败") : "—"}
          sub={snap ? `int 分支 · 快照周 ${snap.weekStart}` : ""}
          upIsGood
          onClick={snap ? () => openDrill(issueDrill(data, `${system.systemName} 质检问题清单`, snap)) : undefined}
        />
        <KpiCard label="未解决问题" value={snap ? fmtInt(issueTotal(snap)) : "—"} upIsGood={false} sub={snap ? `阻断 ${snap.blocker} · Bug ${snap.bug} · 漏洞 ${snap.vuln}` : ""} />
        <KpiCard label="千行问题率" value={snap ? fmtNum(issueTotal(snap) / (snap.loc / 1000), 1) : "—"} specId="quality.issuePerKloc" rawValue={snap ? issueTotal(snap) / (snap.loc / 1000) : null} sub={snap ? `代码 ${fmtInt(snap.loc)} 行` : ""} />
        <KpiCard label="覆盖率 / 重复率" value={snap ? `${fmtPct(snap.coverageLine)} / ${fmtPct(snap.duplication)}` : "—"} sub="行覆盖 / 重复块占比" />
        <KpiCard label="工单量与响应" value={echo ? `${fmtInt(echo.tickets)} 单` : "—"} sub={echo ? `平均首响 ${fmtHours(echo.avgResponseHours)} · 超时率 ${fmtPct(echo.timeoutRate)}` : ""} onClick={() => openDrill(ticketDrill(data, `${system.systemName} 工单清单`, ticketsOf(data, F)))} />
        <KpiCard label="告警 / 健康度" value={alerts ? fmtInt(alerts.total) : "—"} specId="monitor.health" rawValue={alerts?.avgHealth ?? null} sub={alerts ? `平均健康度 ${fmtNum(alerts.avgHealth, 1)} 分` : ""} />
      </KpiRow>

      <SectionTitle title="质量与稳定趋势" />
      <ChartGrid cols={2}>
        <ChartCard
          title="千行问题率 / 覆盖率周度趋势（近 13 个月）"
          subtitle="质量阈状态：见右上"
          extra={snap && <GateTag passed={snap.gatePassed} />}
          height={250}
          option={axisChart({
            categories: (qTrend?.labels ?? []).map((l) => l.slice(2)),
            series: [
              { name: "千行问题率", data: qTrend?.density ?? [], type: "line", color: C.bad },
              { name: "覆盖率", data: qTrend?.coverage ?? [], type: "line", color: C.good, yAxisIndex: 1 },
            ],
            y2Name: "%",
          })}
        />
        <ChartCard
          title="流水线成功率趋势"
          height={250}
          option={axisChart({
            categories: (pipe?.labels ?? []).map(shortMonth),
            series: [{ name: "成功率", data: (pipe?.values ?? []).map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info }],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            markLine: { value: 90, label: "目标", color: C.warn },
          })}
        />
      </ChartGrid>
      <ChartGrid cols={2}>
        <ChartCard
          title="告警数量与健康度"
          height={250}
          option={axisChart({
            categories: (aTrend?.labels ?? []).map(shortMonth),
            series: [
              { name: "严重", data: aTrend?.critical ?? [], stack: "a", color: C.bad },
              { name: "重要", data: aTrend?.major ?? [], stack: "a", color: C.warn },
              { name: "一般", data: aTrend?.minor ?? [], stack: "a", color: "#c3ccd9" },
              { name: "健康度", data: health?.values ?? [], type: "line", color: C.cyan, yAxisIndex: 1 },
            ],
            y2Name: "分",
          })}
        />
        <ChartCard
          title="工单平均响应时效趋势"
          height={250}
          option={axisChart({
            categories: (resp?.labels ?? []).map(shortMonth),
            series: [{ name: "平均首响", data: resp?.values ?? [], type: "line", color: C.warn }],
            yName: "小时",
            markLine: { value: 4, label: "目标 ≤4h", color: C.bad },
          })}
        />
      </ChartGrid>

      <SectionTitle title="最近上线版本" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          rowKey="releaseId"
          dataSource={releases}
          pagination={false}
          columns={[
            { title: "版本", dataIndex: "releaseId", width: 120 },
            { title: "发布日期", dataIndex: "releaseDate", width: 120 },
            { title: "包含需求数", render: (_, r) => r.reqIds.length, align: "right", width: 110 },
            {
              title: "需求",
              render: (_, r) => (
                <span style={{ fontSize: 12, color: "#6b7686" }}>
                  {r.reqIds.slice(0, 6).map((rid) => (
                    <Tag key={rid} style={{ cursor: "pointer" }} onClick={() => navigate(`/detail/requirement/${rid}`)}>
                      {rid}
                    </Tag>
                  ))}
                  {r.reqIds.length > 6 ? `等 ${r.reqIds.length} 项` : ""}
                </span>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
