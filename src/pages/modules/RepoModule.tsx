/** 代码库模块详情页（开发效能）：9 个指标（含 4 个改造项） */
import { useMemo } from "react";
import { Alert, Table } from "antd";
import { useNavigate } from "react-router-dom";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  activeDevTrend,
  avgDevEffort,
  branchCompliance,
  commitRowsOf,
  commitTrend,
  complianceBySystem,
  devEffortByOffice,
  iterationDelivery,
  iterationLateList,
  largeRateTrend,
  netComposition,
  personEfficiency,
  repoKpis,
  reqCommitVolume,
  violationMrs,
} from "../../metrics/repo";
import { axisChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { commitDrill, mrDrill, reqDrill } from "../../components/drills";
import { fmtInt, fmtNum, fmtPct } from "../../utils/format";
import { prevRange } from "../../utils/date";

type ClickParams = { name?: string; seriesName?: string; dataIndex?: number };

export function RepoModule() {
  const data = getMockData();
  const navigate = useNavigate();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const PREV: MetricFilter = useMemo(() => ({ ...prevRange(F.start, F.end), granularity: F.granularity }), [F]);

  const k = useMemo(() => repoKpis(data, F), [data, F]);
  const kPrev = useMemo(() => repoKpis(data, PREV), [data, PREV]);
  const trend = useMemo(() => commitTrend(data, F), [data, F]);
  const devs = useMemo(() => activeDevTrend(data, F), [data, F]);
  const composition = useMemo(() => netComposition(data, F), [data, F]);
  const large = useMemo(() => largeRateTrend(data, F), [data, F]);
  const iters = useMemo(() => iterationDelivery(data, F), [data, F]);
  const compliance = useMemo(() => branchCompliance(data, F), [data, F]);
  const compBySys = useMemo(() => complianceBySystem(data, F).slice(0, 12), [data, F]);
  const volume = useMemo(() => reqCommitVolume(data, F, 12), [data, F]);
  const effort = useMemo(() => avgDevEffort(data, F), [data, F]);
  const effortByOffice = useMemo(() => devEffortByOffice(data, F), [data, F]);
  const persons = useMemo(() => (persona.canSeePersonal ? personEfficiency(data, F).slice(0, 50) : []), [data, F, persona.canSeePersonal]);

  return (
    <div>
      <div className="page-title">代码库模块（开发效能）</div>
      <div className="page-desc">数据来源：代码仓库 + 研发平台（工单绑定）· 有效 Commit 已排除回滚与纯文档提交 · 大提交阈值 500 行（可配置）</div>

      <KpiRow>
        <KpiCard label="有效活跃开发人数" value={fmtInt(k.activeDevs)} delta={k.activeDevs - kPrev.activeDevs} deltaKind="abs" sub="≥1 条有效 Commit 的在职人工账号" />
        <KpiCard label="周期有效 Commit 总数" value={fmtInt(k.commits)} delta={kPrev.commits ? ((k.commits - kPrev.commits) / kPrev.commits) * 100 : null} deltaKind="pct" sub={`日均 ${fmtNum(k.freqDaily, 1)} 次`} />
        <KpiCard label="净代码变更行数" value={fmtInt(k.netLines)} sub={`业务 ${fmtInt(k.netBiz)} · 测试 ${fmtInt(k.netTest)} · 配置 ${fmtInt(k.netCfg)}`} />
        <KpiCard
          label="大提交占比"
          value={fmtPct(k.largeRate)}
          specId="repo.largeRate"
          rawValue={k.largeRate}
          sub={`${fmtInt(k.largeCommits)} 次 >500 行`}
          onClick={() => openDrill(commitDrill(data, "大提交清单", commitRowsOf(data, F).filter((r) => r.largeCommits > 0), "净变更 >500 行", true))}
        />
        <KpiCard label="代码提交量（增+删）" value={fmtInt(k.grossLines)} sub="全部分支提交行数绝对值" />
        <KpiCard label="代码平均开发耗时" value={`${fmtNum(effort.avgDays, 1)} 天`} sub={`Commit 维度 ${fmtNum(effort.perCommitHours, 1)} h/次 · 剔除搁置空档`} />
      </KpiRow>

      <SectionTitle title="产能趋势" />
      <ChartGrid cols={3}>
        <ChartCard
          title="有效 Commit 与活跃开发人数"
          height={250}
          option={axisChart({
            categories: trend.labels.map(shortMonth),
            series: [
              { name: "有效 Commit", data: trend.commits, color: C.info },
              { name: "活跃开发人数", data: devs.values, type: "line", color: C.good, yAxisIndex: 1 },
            ],
            yName: "次",
            y2Name: "人",
          })}
        />
        <ChartCard
          title="净代码变更构成"
          subtitle="业务 / 测试 / 配置三分类"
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
          height={250}
          option={axisChart({
            categories: large.labels.map(shortMonth),
            series: [{ name: "大提交占比", data: large.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.bad }],
            markLine: { value: 10, label: "目标 ≤10%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{
            click: () => openDrill(commitDrill(data, "大提交清单", commitRowsOf(data, F).filter((r) => r.largeCommits > 0), undefined, true)),
          }}
          drillHint="点击 → 大提交清单"
        />
      </ChartGrid>

      <SectionTitle title="需求关联（改造项）" desc="迭代交付达成率 / 需求代码提交量 / 分支合规率 / 开发耗时" />
      <ChartGrid cols={2}>
        <ChartCard
          title="迭代代码交付达成率"
          subtitle="按时合入主干需求 ÷ 迭代规划有效需求"
          height={260}
          option={axisChart({
            categories: iters.map((i) => i.name),
            series: [{ name: "达成率", data: iters.map((i) => (i.rate === null ? null : Math.round(i.rate))), color: C.cyan, showValues: true }],
            markLine: { value: 80, label: "目标 80%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            rotateLabels: 30,
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const it = iters.find((x) => x.name === p.name);
              if (it) openDrill(reqDrill(data, `${it.name} 未按时合入清单`, iterationLateList(data, F, it.iterationId), `迭代周期 ${it.range}`));
            },
          }}
          drillHint="点击迭代 → 未按时合入清单（计划/实际合入 · 延迟原因）"
        />
        <ChartCard
          title="需求代码提交量 TOP"
          subtitle="单需求开发启动 → 合入主干的关联有效 Commit"
          height={260}
          option={axisChart({
            categories: volume.map((r) => r.reqId),
            horizontal: true,
            series: [{ name: "Commit 数", data: volume.map((r) => r.commits), color: C.info, showValues: true }],
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = volume.find((x) => x.reqId === p.name);
              if (row) openDrill(commitDrill(data, `${row.reqId} 关联 Commit`, commitRowsOf(data, F).filter((c) => c.reqId === row.reqId), row.title));
            },
          }}
          drillHint="点击需求 → Commit 清单"
        />
      </ChartGrid>
      <ChartGrid cols={2}>
        <ChartCard
          title="分支使用合规率（按系统，后进 12 位）"
          subtitle={`整体 ${fmtPct(compliance.rate)}：符合 Feature 分支规范合并的 MR 占比`}
          height={260}
          option={axisChart({
            categories: compBySys.map((s) => s.name),
            horizontal: true,
            series: [{ name: "合规率", data: compBySys.map((s) => (s.rate === null ? null : Math.round(s.rate * 10) / 10)), color: C.good, showValues: true }],
            markLine: { value: 90, label: "目标 90%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{
            click: (params) => {
              const p = params as ClickParams;
              const row = compBySys.find((x) => x.name === p.name);
              if (row) openDrill(mrDrill(data, `${row.name} 违规 MR 清单`, violationMrs(data, { ...F, systemId: row.systemId })));
            },
          }}
          drillHint="点击系统 → 违规 MR 清单"
        />
        <ChartCard
          title="代码平均开发耗时（按处室）"
          subtitle="需求维度平均有效开发天数（剔除搁置）"
          height={260}
          option={axisChart({
            categories: effortByOffice.map((o) => o.name),
            series: [{ name: "平均开发天数", data: effortByOffice.map((o) => (o.avgDays === null ? null : Math.round(o.avgDays * 10) / 10)), color: C.purple, showValues: true }],
            yName: "天",
          })}
        />
      </ChartGrid>

      {persona.canSeePersonal ? (
        <>
          <SectionTitle title="人员提交明细（TOP 50）" desc="点击行 → 个人工作台" />
          <div className="chart-card" style={{ marginBottom: 14 }}>
            <Table
              size="small"
              dataSource={persons}
              rowKey="personId"
              pagination={{ pageSize: 10, size: "small" }}
              onRow={(row) => ({ onClick: () => navigate(`/detail/person/${row.personId}`), className: "clickable-row" })}
              columns={[
                { title: "姓名", dataIndex: "name", width: 100 },
                { title: "角色", dataIndex: "role", width: 70 },
                { title: "有效 Commit", dataIndex: "commits", align: "right", sorter: (a, b) => a.commits - b.commits, defaultSortOrder: "descend" },
                { title: "净变更行", dataIndex: "netLines", align: "right", render: (v: number) => fmtInt(v) },
                { title: "大提交占比", dataIndex: "largeRate", align: "right", render: (v: number | null) => <span style={{ color: v !== null && v > 20 ? C.bad : undefined }}>{fmtPct(v)}</span> },
                { title: "活跃天数", dataIndex: "activeDays", align: "right" },
              ]}
            />
          </div>
        </>
      ) : (
        <Alert type="info" showIcon style={{ marginBottom: 14 }} message="人员提交明细仅处经理及以上身份可见" />
      )}
    </div>
  );
}
