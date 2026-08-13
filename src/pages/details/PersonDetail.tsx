/** 人员画像：贡献 + AI 效率（受个人粒度权限约束） */
import { useMemo } from "react";
import { Button, Result, Table, Tag } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { getMockData } from "../../mock";
import { ANCHOR, addDays } from "../../utils/date";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import { commitRowsOf, repoKpis } from "../../metrics/repo";
import { acceptRateTrend, aiCodeTrend, aiKpis, personAiDaily } from "../../metrics/ai";
import { deriveCommitDetails } from "../../mock/derive";
import { axisChart, calendarHeatmap, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { aiDailyDrill } from "../../components/drills";
import { fmtInt, fmtPct } from "../../utils/format";

export function PersonDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));

  const person = data.persons.find((p) => p.personId === id);
  const allowed = persona.canSeePersonal || persona.personId === id;

  const F: MetricFilter = useMemo(() => ({ start: filter.start, end: filter.end, granularity: filter.granularity, personId: id }), [filter, id]);

  const repo = useMemo(() => (person && allowed ? repoKpis(data, F) : null), [data, F, person, allowed]);
  const ai = useMemo(() => (person && allowed ? aiKpis(data, F) : null), [data, F, person, allowed]);
  const teamAccept = useMemo(
    () => (person && allowed ? aiKpis(data, { start: F.start, end: F.end, officeId: person.officeId }) : null),
    [data, F, person, allowed],
  );
  const calendar = useMemo(() => {
    if (!person || !allowed) return { data: [] as Array<[string, number]>, max: 4 };
    const rows = commitRowsOf(data, { start: addDays(ANCHOR, -119), end: ANCHOR, personId: person.personId });
    const byDate = new Map<string, number>();
    for (const r of rows) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.commits);
    return { data: [...byDate.entries()] as Array<[string, number]>, max: Math.max(4, ...byDate.values()) };
  }, [data, person, allowed]);
  const accept = useMemo(() => (person && allowed ? acceptRateTrend(data, F) : null), [data, F, person, allowed]);
  const aiCode = useMemo(() => (person && allowed ? aiCodeTrend(data, F) : null), [data, F, person, allowed]);
  const recentCommits = useMemo(() => {
    if (!person || !allowed) return [];
    const rows = commitRowsOf(data, F).slice(-40).reverse();
    return deriveCommitDetails(data, rows, 200);
  }, [data, F, person, allowed]);

  if (!person) {
    return <Result status="404" title="人员不存在" extra={<Button onClick={() => navigate(-1)}>返回</Button>} />;
  }
  if (!allowed) {
    return (
      <Result
        status="403"
        title="个人粒度数据受限"
        subTitle="个人明细仅处经理及以上身份可见；一线身份仅可查看本人数据。可通过顶部身份模拟器切换身份体验。"
        extra={<Button onClick={() => navigate(-1)}>返回</Button>}
      />
    );
  }

  const office = data.offices.find((o) => o.officeId === person.officeId);
  const systems = person.systemIds.map((sid) => data.systems.find((s) => s.systemId === sid)?.systemName ?? sid).join(" / ");

  return (
    <div>
      <div className="page-title">
        人员画像 · {person.name} {!person.active && <Tag>已离职</Tag>}
      </div>
      <div className="page-desc">
        {office?.officeName} · {systems} · {person.role} · 入职 {person.joinDate} ｜ {F.start} ~ {F.end}
      </div>

      <KpiRow>
        <KpiCard label="有效 Commit" value={fmtInt(repo?.commits ?? 0)} sub={`活跃天数内日均 ${repo && repo.commits ? (repo.commits / Math.max(1, repo.activeDevs)).toFixed(0) : "—"}`} />
        <KpiCard label="净变更行数" value={fmtInt(repo?.netLines ?? 0)} sub={`业务 ${fmtInt(repo?.netBiz ?? 0)} · 测试 ${fmtInt(repo?.netTest ?? 0)}`} />
        <KpiCard label="大提交占比" value={fmtPct(repo?.largeRate ?? null)} specId="repo.largeRate" rawValue={repo?.largeRate ?? null} sub={`${fmtInt(repo?.largeCommits ?? 0)} 次 >500 行`} />
        <KpiCard
          label="补全采纳率"
          value={fmtPct(ai?.acceptRate ?? null)}
          specId="ai.acceptRate"
          rawValue={ai?.acceptRate ?? null}
          delta={ai?.acceptRate != null && teamAccept?.acceptRate != null ? ai.acceptRate - teamAccept.acceptRate : null}
          sub={`团队均值 ${fmtPct(teamAccept?.acceptRate ?? null)}`}
        />
        <KpiCard label="AI 生成代码" value={fmtInt(ai?.aiLines ?? 0)} sub={`生成率 ${fmtPct(ai?.genRate ?? null)}`} />
        <KpiCard
          label="AI 使用日明细"
          value="查看"
          sub="个人 × 日最细粒度"
          onClick={() => openDrill(aiDailyDrill(data, `${person.name} AI 使用日明细`, personAiDaily(data, F, person.personId)))}
        />
      </KpiRow>

      <SectionTitle title="贡献与效率" />
      <ChartGrid cols={2}>
        <ChartCard title="Commit 日历（近 120 天）" height={220} option={calendarHeatmap({ range: [addDays(ANCHOR, -119), ANCHOR], data: calendar.data, max: calendar.max })} />
        <ChartCard
          title="补全采纳率与 AI 生成占比"
          height={220}
          option={axisChart({
            categories: (accept?.labels ?? []).map(shortMonth),
            series: [
              { name: "采纳率", data: (accept?.values ?? []).map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info },
              { name: "AI 生成行", data: aiCode?.ai ?? [], color: C.good, yAxisIndex: 1 },
            ],
            yFmt: (v) => `${v}%`,
            y2Name: "行",
          })}
        />
      </ChartGrid>

      <SectionTitle title="最近 Commit 明细" desc="按需派生，与聚合口径一致" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          rowKey="hash"
          dataSource={recentCommits}
          pagination={{ pageSize: 10, size: "small" }}
          columns={[
            { title: "Commit", dataIndex: "hash", width: 100 },
            { title: "时间", dataIndex: "time", width: 140 },
            { title: "系统", dataIndex: "systemId", width: 120, render: (v: string) => data.systems.find((s) => s.systemId === v)?.systemName ?? v },
            { title: "关联需求", dataIndex: "reqId", width: 110, render: (v?: string) => v ?? "" },
            { title: "分支", dataIndex: "branch", width: 160 },
            { title: "净变更", dataIndex: "net", align: "right", render: (v: number, r) => <span style={{ color: r.isLarge ? "#e5484d" : undefined, fontWeight: r.isLarge ? 600 : 400 }}>{v}</span> },
          ]}
        />
      </div>
    </div>
  );
}
