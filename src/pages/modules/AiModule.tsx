/** AI 编程模块详情页（CodeBuddy 研效）：15 个指标 + 口径切换（按次/按行/按字符） */
import { useMemo, useState } from "react";
import { Alert, Segmented, Table } from "antd";
import { getMockData } from "../../mock";
import type { MetricFilter } from "../../metrics/common";
import { shortMonth } from "../../metrics/common";
import {
  AI_UNIT_LABELS,
  acceptRateTrend,
  activeTrend,
  aiCodeTrend,
  aiKpis,
  chatUsageTrend,
  genAcceptTrend,
  genRateTrend,
  officeAiRank,
  personAiRank,
  type AiUnit,
} from "../../metrics/ai";
import { axisChart, C } from "../../charts/options";
import { KpiCard } from "../../components/KpiCard";
import { ChartCard } from "../../components/ChartCard";
import { ChartGrid, KpiRow, SectionTitle } from "../../components/common";
import { useAppStore, personaOf } from "../../store/app";
import { fmtInt, fmtPct } from "../../utils/format";
import { prevRange } from "../../utils/date";

export function AiModule() {
  const data = getMockData();
  const filter = useAppStore((s) => s.filter);
  const openDrill = useAppStore((s) => s.openDrill);
  const persona = personaOf(useAppStore((s) => s.personaKey));
  const [unit, setUnit] = useState<AiUnit>("count");

  const F: MetricFilter = useMemo(() => ({ ...filter }), [filter]);
  const PREV: MetricFilter = useMemo(() => ({ ...prevRange(F.start, F.end), granularity: F.granularity }), [F]);

  const k = useMemo(() => aiKpis(data, F, unit), [data, F, unit]);
  const kPrev = useMemo(() => aiKpis(data, PREV, unit), [data, PREV, unit]);
  const active = useMemo(() => activeTrend(data, F), [data, F]);
  const genAccept = useMemo(() => genAcceptTrend(data, F, unit), [data, F, unit]);
  const acceptRate = useMemo(() => acceptRateTrend(data, F, unit), [data, F, unit]);
  const genRate = useMemo(() => genRateTrend(data, F), [data, F]);
  const chat = useMemo(() => chatUsageTrend(data, F), [data, F]);
  const aiCode = useMemo(() => aiCodeTrend(data, F), [data, F]);
  const officeRank = useMemo(() => officeAiRank(data, F, unit), [data, F, unit]);

  const unitSuffix = unit === "count" ? "次" : unit === "lines" ? "行" : "字符";

  return (
    <div>
      <div className="page-title">AI 编程模块（CodeBuddy 研效看板）</div>
      <div className="page-desc">数据来源：CodeBuddy 平台 · 环比 = 与等长上一周期对比 · 补全类指标支持按次/按行/按字符切换</div>

      <SectionTitle
        title="核心指标"
        extra={<Segmented size="small" value={unit} onChange={(v) => setUnit(v as AiUnit)} options={(Object.keys(AI_UNIT_LABELS) as AiUnit[]).map((u) => ({ label: AI_UNIT_LABELS[u], value: u }))} />}
      />
      <KpiRow>
        <KpiCard label="总活跃用户数" value={fmtInt(k.totalActive)} delta={k.totalActive - kPrev.totalActive} deltaKind="abs" sub={`补全 ${fmtInt(k.completionActive)} · 对话 ${fmtInt(k.chatActive)}`} />
        <KpiCard label="总对话次数" value={fmtInt(k.chats)} delta={kPrev.chats ? ((k.chats - kPrev.chats) / kPrev.chats) * 100 : null} deltaKind="pct" sub={`指令 ${fmtInt(k.commands)} · 引用上下文 ${fmtInt(k.contextRefs)} · 对话后操作 ${fmtInt(k.postChatOps)}`} />
        <KpiCard label={`补全生成数（${unitSuffix}）`} value={fmtInt(k.gen)} delta={kPrev.gen ? ((k.gen - kPrev.gen) / kPrev.gen) * 100 : null} deltaKind="pct" sub={`采纳 ${fmtInt(k.accept)} ${unitSuffix}`} />
        <KpiCard label="补全采纳率" value={fmtPct(k.acceptRate)} specId="ai.acceptRate" rawValue={k.acceptRate} delta={k.acceptRate !== null && kPrev.acceptRate !== null ? k.acceptRate - kPrev.acceptRate : null} />
        <KpiCard label="AI 生成代码量（行）" value={fmtInt(k.aiLines)} sub={`总新增 ${fmtInt(k.newLines)} 行`} />
        <KpiCard label="代码生成率" value={fmtPct(k.genRate)} specId="ai.genRate" rawValue={k.genRate} delta={k.genRate !== null && kPrev.genRate !== null ? k.genRate - kPrev.genRate : null} />
      </KpiRow>

      <SectionTitle title="活跃与使用" />
      <ChartGrid cols={2}>
        <ChartCard
          title="活跃用户趋势"
          subtitle="桶内去重：总活跃 / 补全活跃 / 对话活跃"
          height={260}
          option={axisChart({
            categories: active.labels.map(shortMonth),
            series: [
              { name: "总活跃", data: active.total, type: "line", color: C.info, area: true },
              { name: "补全活跃", data: active.completion, type: "line", color: C.cyan },
              { name: "对话活跃", data: active.chat, type: "line", color: C.purple },
            ],
          })}
        />
        <ChartCard
          title="对话使用构成"
          subtitle="对话 / 指令 / 引用上下文 / 对话后操作"
          height={260}
          option={axisChart({
            categories: chat.labels.map(shortMonth),
            stacked: true,
            series: [
              { name: "对话", data: chat.chats, color: C.purple },
              { name: "使用指令", data: chat.commands, color: C.info },
              { name: "引用上下文", data: chat.contextRefs, color: C.cyan },
              { name: "对话后操作", data: chat.postChatOps, color: C.neutral },
            ],
          })}
        />
      </ChartGrid>

      <SectionTitle title="补全与代码生成" />
      <ChartGrid cols={3}>
        <ChartCard
          title={`补全生成 vs 采纳（${AI_UNIT_LABELS[unit]}）`}
          height={250}
          option={axisChart({
            categories: genAccept.labels.map(shortMonth),
            series: [
              { name: "生成", data: genAccept.gen, color: "#c3ccd9" },
              { name: "采纳", data: genAccept.accept, color: C.good },
            ],
          })}
        />
        <ChartCard
          title="补全采纳率趋势"
          subtitle="加权口径：Σ采纳 ÷ Σ生成"
          height={250}
          option={axisChart({
            categories: acceptRate.labels.map(shortMonth),
            series: [{ name: "采纳率", data: acceptRate.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.info }],
            markLine: { value: 30, label: "目标 30%", color: C.warn },
            yFmt: (v) => `${v}%`,
            tooltipSuffix: "%",
          })}
        />
        <ChartCard
          title="AI 生成代码量与生成率"
          subtitle="AI 生成行（柱）/ 其他新增行（柱）/ 生成率（线）"
          height={250}
          option={axisChart({
            categories: aiCode.labels.map(shortMonth),
            series: [
              { name: "AI 生成", data: aiCode.ai, stack: "code", color: C.good },
              { name: "其他新增", data: aiCode.other, stack: "code", color: "#c3ccd9" },
              { name: "代码生成率", data: genRate.values.map((v) => (v === null ? null : Math.round(v * 10) / 10)), type: "line", color: C.bad, yAxisIndex: 1 },
            ],
            yName: "行",
            y2Name: "%",
          })}
        />
      </ChartGrid>

      <SectionTitle title="处室对比" desc="活跃率 = 去重活跃用户 ÷ 在职人数；点击行查看人员明细（受权限约束）" />
      <div className="chart-card" style={{ marginBottom: 14 }}>
        <Table
          size="small"
          dataSource={officeRank}
          rowKey="officeId"
          pagination={false}
          onRow={(row) => ({
            onClick: () => {
              if (!persona.canSeePersonal) return;
              const persons = personAiRank(data, { ...F, officeId: row.officeId });
              openDrill({
                title: `${row.name} 人员 AI 采纳明细`,
                columns: [
                  { key: "name", title: "姓名", width: 90 },
                  { key: "activeDays", title: "活跃天数", width: 90 },
                  { key: "gen", title: `生成(${unitSuffix})`, width: 100 },
                  { key: "accept", title: `采纳(${unitSuffix})`, width: 100 },
                  { key: "acceptRate", title: "采纳率", width: 90, render: (v) => fmtPct(v as number | null) },
                  { key: "aiLines", title: "AI 生成行", width: 100 },
                  { key: "newLines", title: "总新增行", width: 100 },
                  { key: "genRate", title: "代码生成率", width: 100, render: (v) => fmtPct(v as number | null) },
                ],
                rows: persons as unknown as Record<string, unknown>[],
              });
            },
            className: persona.canSeePersonal ? "clickable-row" : undefined,
          })}
          columns={[
            { title: "处室", dataIndex: "name", width: 110 },
            { title: "在职人数", dataIndex: "headcount", align: "right" },
            { title: "活跃用户", dataIndex: "totalActive", align: "right" },
            { title: "活跃率", dataIndex: "activeRate", align: "right", render: (v: number | null) => <b style={{ color: v !== null && v >= 60 ? C.good : undefined }}>{fmtPct(v)}</b>, sorter: (a, b) => (a.activeRate ?? 0) - (b.activeRate ?? 0), defaultSortOrder: "descend" },
            { title: `补全生成(${unitSuffix})`, dataIndex: "gen", align: "right", render: (v: number) => fmtInt(v) },
            { title: "采纳率", dataIndex: "acceptRate", align: "right", render: (v: number | null) => fmtPct(v) },
            { title: "AI 生成行", dataIndex: "aiLines", align: "right", render: (v: number) => fmtInt(v) },
            { title: "代码生成率", dataIndex: "genRate", align: "right", render: (v: number | null) => fmtPct(v), sorter: (a, b) => (a.genRate ?? 0) - (b.genRate ?? 0) },
          ]}
        />
      </div>
      {!persona.canSeePersonal && <Alert type="info" showIcon style={{ marginBottom: 14 }} message="个人粒度明细仅处经理及以上身份可见；一线身份可在「个人工作台」查看本人日明细" />}
    </div>
  );
}
