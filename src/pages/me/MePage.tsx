/**
 * 个人工作台（开发/运维一线）：指标翻译成"今天的动作"。
 * 原则：只对标团队均值，不做个人排名。
 */
import { useMemo } from "react";
import { Empty, Tag } from "antd";
import { getMockData } from "../../mock";
import { FIXED_PERSONS } from "../../mock/catalog";
import { ANCHOR, addDays, diffDays } from "../../utils/date";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import { acceptRateTrend, aiCodeTrend, aiKpis, chatUsageTrend, personAiDaily } from "../../metrics/ai";
import { commitRowsOf, netOf, repoKpis } from "../../metrics/repo";
import { latestSnapshots, issueTotal } from "../../metrics/quality";
import { failedRuns, successTrend } from "../../metrics/pipeline";
import { ticketsOf } from "../../metrics/echo";
import { healthTrend } from "../../metrics/monitor";
import { deriveQualityIssues } from "../../mock/derive";
import { axisChart, calendarHeatmap, gaugeChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, GateTag, KpiRow, SectionTitle, SeverityTag } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { aiDailyDrill, commitDrill, issueDrill, reqDrill, runDrill, ticketDrill } from "../../components/drills";
import { fmtInt, fmtPct } from "../../utils/format";

export function MePage() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));

  // 非一线身份浏览时以示例人员（王小坤）呈现
  const personId = persona.personId && persona.key === "ic" ? persona.personId : FIXED_PERSONS.ic.personId;
  const person = data.persons.find((p) => p.personId === personId)!;
  const systemId = person.systemIds[0];
  const system = data.systems.find((s) => s.systemId === systemId)!;

  const F: MetricFilter = useMemo(() => ({ start: filter.start, end: filter.end, granularity: filter.granularity, personId }), [filter, personId]);
  const SYS: MetricFilter = useMemo(() => ({ start: filter.start, end: filter.end, granularity: filter.granularity, systemId }), [filter, systemId]);
  const WEEK: MetricFilter = useMemo(() => ({ start: addDays(ANCHOR, -6), end: ANCHOR }), []);
  const M30: MetricFilter = useMemo(() => ({ start: addDays(ANCHOR, -29), end: ANCHOR }), []);

  const m = useMemo(() => {
    const week = repoKpis(data, { ...WEEK, personId });
    const ai30 = aiKpis(data, { ...M30, personId });
    const teamAi30 = aiKpis(data, { ...M30, officeId: person.officeId });
    const snap = latestSnapshots(data, { ...SYS }, "int")[0];
    const failed = failedRuns(data, { ...WEEK, systemId });
    const openTickets = ticketsOf(data, { ...M30, systemId }).filter((t) => t.responseHours === undefined || t.resolvedAt === undefined);
    const myReqs = data.requirements.filter((r) => r.ownerId === personId && r.stage !== "已上线");
    const dueReqs = myReqs.filter((r) => !r.intDoneAt && (r.intPlannedAt < ANCHOR || diffDays(ANCHOR, r.intPlannedAt) <= 7));
    return { week, ai30, teamAi30, snap, failed, openTickets, myReqs, dueReqs };
  }, [data, WEEK, M30, SYS, personId, person.officeId, systemId]);

  const myCommits = useMemo(() => commitRowsOf(data, F), [data, F]);
  const calendar = useMemo(() => {
    const rows = commitRowsOf(data, { start: addDays(ANCHOR, -119), end: ANCHOR, personId });
    const byDate = new Map<string, number>();
    for (const r of rows) byDate.set(r.date, (byDate.get(r.date) ?? 0) + r.commits);
    const max = Math.max(4, ...byDate.values());
    return { data: [...byDate.entries()] as Array<[string, number]>, max };
  }, [data, personId]);
  const myAccept = useMemo(() => acceptRateTrend(data, F), [data, F]);
  const teamAccept = useMemo(() => acceptRateTrend(data, { start: F.start, end: F.end, granularity: F.granularity, officeId: person.officeId }), [data, F, person.officeId]);
  const myAiCode = useMemo(() => aiCodeTrend(data, F), [data, F]);
  const myChat = useMemo(() => chatUsageTrend(data, F), [data, F]);
  const sysSuccess = useMemo(() => successTrend(data, SYS), [data, SYS]);
  const sysHealth = useMemo(() => healthTrend(data, SYS), [data, SYS]);
  const topIssues = useMemo(() => (m.snap ? deriveQualityIssues(m.snap, system.systemName, 60).slice(0, 6) : []), [m.snap, system.systemName]);

  const largeRows = useMemo(() => myCommits.filter((r) => r.largeCommits > 0), [myCommits]);

  return (
    <div>
      <div className="page-title">个人工作台 · {person.name}</div>
      <div className="page-desc">
        {data.offices.find((o) => o.officeId === person.officeId)?.officeName} · {system.systemName} · {person.role}
        ｜个人视图只对标团队均值，不做个人排名 · {F.start} ~ {F.end}
      </div>

      <KpiRow>
        <KpiCard label="本周 Commit" value={fmtInt(m.week.commits)} sub={`净变更 ${fmtInt(m.week.netLines)} 行（近 7 天）`} />
        <KpiCard
          label="补全采纳率（近 30 天）"
          value={fmtPct(m.ai30.acceptRate)}
          specId="ai.acceptRate"
          rawValue={m.ai30.acceptRate}
          delta={m.ai30.acceptRate !== null && m.teamAi30.acceptRate !== null ? m.ai30.acceptRate - m.teamAi30.acceptRate : null}
          sub={`团队均值 ${fmtPct(m.teamAi30.acceptRate)} · 差值见箭头`}
        />
        <KpiCard
          label="我系统待修复问题"
          value={m.snap ? fmtInt(issueTotal(m.snap)) : "—"}
          sub={m.snap ? `阻断 ${m.snap.blocker} · 严重 ${m.snap.critical}` : ""}
          upIsGood={false}
          onClick={m.snap ? () => openDrill(issueDrill(data, `${system.systemName} 质检问题清单`, m.snap!)) : undefined}
        />
        <KpiCard
          label="失败待修复流水线"
          value={fmtInt(m.failed.length)}
          sub="近 7 天失败执行"
          upIsGood={false}
          onClick={() => openDrill(runDrill(data, `${system.systemName} 失败流水线（近 7 天）`, m.failed))}
        />
        <KpiCard
          label="待跟进工单"
          value={fmtInt(m.openTickets.length)}
          sub="近 30 天未响应/未解决"
          upIsGood={false}
          onClick={() => openDrill(ticketDrill(data, `${system.systemName} 待跟进工单`, m.openTickets))}
        />
        <KpiCard
          label="我的临期/超期需求"
          value={fmtInt(m.dueReqs.length)}
          sub={`在途共 ${m.myReqs.length} 条`}
          upIsGood={false}
          onClick={() => openDrill(reqDrill(data, "我的临期/超期需求", m.dueReqs))}
        />
      </KpiRow>

      <SectionTitle title="今日待办" desc="从指标直达对象：文件:行 / 执行记录 / 工单 / 需求" />
      <ChartGrid cols={2}>
        <div className="todo-card">
          <div className="chart-card-title" style={{ marginBottom: 8 }}>
            待修复质检问题（按严重度）
            {m.snap && <span style={{ marginLeft: 8 }}><GateTag passed={m.snap.gatePassed} /></span>}
          </div>
          {topIssues.length ? (
            topIssues.map((i) => (
              <div key={i.issueId} className="todo-item" onClick={() => m.snap && openDrill(issueDrill(data, `${system.systemName} 质检问题清单`, m.snap))}>
                <span className="todo-item-title">
                  <SeverityTag severity={i.severity} /> {i.rule} · <span style={{ color: "#8a94a6" }}>{i.file.split("/").pop()}:{i.line}</span>
                </span>
                <span className="todo-item-meta">预估 {i.debtMinutes}min</span>
              </div>
            ))
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无问题" />
          )}
        </div>
        <div className="todo-card">
          <div className="chart-card-title" style={{ marginBottom: 8 }}>失败流水线与待响应工单</div>
          {m.failed.slice(0, 3).map((r) => (
            <div key={r.runId} className="todo-item" onClick={() => openDrill(runDrill(data, "失败流水线明细", m.failed))}>
              <span className="todo-item-title">
                <Tag color="error">失败</Tag>
                {data.pipelines.find((p) => p.pipelineId === r.pipelineId)?.name} · {r.failureCategory}
              </span>
              <span className="todo-item-meta">{r.date} {r.time}</span>
            </div>
          ))}
          {m.openTickets.slice(0, 3).map((t) => (
            <div key={t.ticketId} className="todo-item" onClick={() => openDrill(ticketDrill(data, "待跟进工单", m.openTickets))}>
              <span className="todo-item-title">
                <Tag color="warning">工单</Tag>
                {t.title}
              </span>
              <span className="todo-item-meta">{t.createdAt}</span>
            </div>
          ))}
          {m.dueReqs.slice(0, 2).map((r) => (
            <div key={r.reqId} className="todo-item" onClick={() => openDrill(reqDrill(data, "我的临期/超期需求", m.dueReqs))}>
              <span className="todo-item-title">
                <Tag color={r.intPlannedAt < ANCHOR ? "error" : "warning"}>{r.intPlannedAt < ANCHOR ? "超期" : "临期"}</Tag>
                {r.reqId} {r.title}
              </span>
              <span className="todo-item-meta">计划 {r.intPlannedAt}</span>
            </div>
          ))}
          {!m.failed.length && !m.openTickets.length && !m.dueReqs.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="全部处理完毕" />}
        </div>
      </ChartGrid>

      <SectionTitle title="我的贡献" />
      <ChartGrid cols={2}>
        <ChartCard
          title="Commit 日历（近 120 天）"
          subtitle="每日有效 Commit 次数"
          height={220}
          option={calendarHeatmap({ range: [addDays(ANCHOR, -119), ANCHOR], data: calendar.data, max: calendar.max })}
          onEvents={{
            click: () => openDrill(commitDrill(data, `${person.name} Commit 明细`, myCommits)),
          }}
          drillHint="点击 → Commit 变更明细"
        />
        <ChartCard
          title={`大提交提醒（净变更 >500 行，${largeRows.length ? `${largeRows.reduce((a, r) => a + r.largeCommits, 0)} 次` : "无"}）`}
          subtitle="大提交不利于评审与回滚，建议拆分"
          height={220}
          option={undefined}
          empty={!largeRows.length}
        >
          <div style={{ maxHeight: 220, overflow: "auto" }}>
            {largeRows.slice(0, 8).map((r) => (
              <div key={`${r.date}-${r.systemId}`} className="todo-item" onClick={() => openDrill(commitDrill(data, `${person.name} 大提交明细`, largeRows, undefined, true))}>
                <span className="todo-item-title">
                  <Tag color="error">{r.largeCommits} 次大提交</Tag>
                  {r.date} · {data.systems.find((s) => s.systemId === r.systemId)?.systemName} {r.reqId ? `· ${r.reqId}` : ""}
                </span>
                <span className="todo-item-meta">当日净变更 {fmtInt(netOf(r))} 行</span>
              </div>
            ))}
          </div>
        </ChartCard>
      </ChartGrid>

      <SectionTitle title="我的 AI 效率" desc="口径与 AI 编程模块一致（加权率）" />
      <ChartGrid cols={3}>
        <ChartCard
          title="补全采纳率 vs 团队均值"
          subtitle="我的采纳率（实线）对标团队（虚线基准）"
          height={240}
          option={axisChart({
            categories: myAccept.labels.map(shortMonth),
            series: [
              { name: "我的采纳率", data: myAccept.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info },
              { name: "团队均值", data: teamAccept.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.neutral },
            ],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
          onEvents={{ click: () => openDrill(aiDailyDrill(data, `${person.name} AI 使用日明细`, personAiDaily(data, F, personId))) }}
          drillHint="点击 → 我的 AI 使用日明细"
        />
        <ChartCard
          title="AI 生成代码占比"
          subtitle="AI 生成行 vs 其他新增行"
          height={240}
          option={axisChart({
            categories: myAiCode.labels.map(shortMonth),
            stacked: true,
            series: [
              { name: "AI 生成", data: myAiCode.ai, color: C.good },
              { name: "其他新增", data: myAiCode.other, color: "#c3ccd9" },
            ],
            yName: "行",
          })}
        />
        <ChartCard
          title="对话与指令使用"
          subtitle="对话 / 指令 / 引用上下文 / 对话后操作"
          height={240}
          option={axisChart({
            categories: myChat.labels.map(shortMonth),
            stacked: true,
            series: [
              { name: "对话", data: myChat.chats, color: C.purple },
              { name: "指令", data: myChat.commands, color: C.info },
              { name: "引用上下文", data: myChat.contextRefs, color: C.cyan },
              { name: "对话后操作", data: myChat.postChatOps, color: C.neutral },
            ],
          })}
        />
      </ChartGrid>

      <SectionTitle title={`我的系统 · ${system.systemName}`} />
      <ChartGrid cols={3}>
        <ChartCard
          title="质量概览"
          subtitle="int 分支最新快照"
          height={240}
          option={gaugeChart({ value: m.snap?.coverageLine ?? null, name: "行覆盖率", target: 50 })}
          onEvents={{ click: () => m.snap && openDrill(issueDrill(data, `${system.systemName} 质检问题清单`, m.snap)) }}
          drillHint={m.snap ? `质量阈${m.snap.gatePassed ? "通过" : "失败"} · 重复率 ${fmtPct(m.snap.duplication)} · 千行问题率 ${(issueTotal(m.snap) / (m.snap.loc / 1000)).toFixed(1)} · 点击看问题清单` : undefined}
        />
        <ChartCard
          title="流水线成功率趋势"
          subtitle="本系统全部环境"
          height={240}
          option={axisChart({
            categories: sysSuccess.labels.map(shortMonth),
            series: [{ name: "成功率", data: sysSuccess.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.good }],
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
            markLine: { value: 90, label: "目标", color: C.warn },
          })}
        />
        <ChartCard
          title="系统健康度趋势"
          subtitle="运维综合评分（0-100）"
          height={240}
          option={axisChart({
            categories: sysHealth.labels.map(shortMonth),
            series: [{ name: "健康度", data: sysHealth.values, type: "line", color: C.cyan, area: true }],
            markLine: { value: 85, label: "目标 85", color: C.warn },
          })}
        />
      </ChartGrid>
    </div>
  );
}
