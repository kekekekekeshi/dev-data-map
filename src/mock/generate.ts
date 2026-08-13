/**
 * 模拟数据主生成器：固定种子、可复现。
 * 原则：事实级造数 + 指标即席聚合；剧情注入见 catalog.SCENARIO。
 */
import type {
  AiUsageFact,
  AlertHealthFact,
  CommitDailyFact,
  DefectFact,
  DefectSeverity,
  DefectStatus,
  DoneStage,
  Iteration,
  MainRequirement,
  MockData,
  MrFact,
  Person,
  Pipeline,
  PipelineRunFact,
  QualitySnapshotFact,
  Release,
  Requirement,
  SystemInfo,
  TestCaseFact,
  TestRunFact,
  TicketFact,
} from "../types";
import { ANCHOR, DATA_START, addDays, diffDays, eachDay, isWorkday, monthOf, weekStartOf } from "../utils/date";
import {
  DEMAND_DEPTS,
  FIXED_PERSONS,
  GIVEN_NAMES,
  OFFICES,
  PROJECT_XDHX,
  SCENARIO,
  SURNAMES,
  SYSTEMS,
} from "./catalog";
import { aggregateDay, commitBehaviorOf, genDayCommits } from "./commitDetail";
import { chance, createRng, logNormal, pick, randFloat, randInt, splitTotal, type Rng } from "./rng";

/* ---------- 小工具 ---------- */

function poisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng();
  } while (p > l && k < 60);
  return k - 1;
}

/** 距 2025-08 的月序（0..12） */
function monthIndex(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return (y - 2025) * 12 + (m - 8);
}

const officeById = new Map(OFFICES.map((o) => [o.officeId, o]));
const systemById = new Map(SYSTEMS.map((s) => [s.systemId, s]));
const systemsByOffice = new Map(OFFICES.map((o) => [o.officeId, SYSTEMS.filter((s) => s.officeId === o.officeId)]));

const capOf = (officeId: string) => officeById.get(officeId)?.capabilityFactor ?? 1;
const cplxOf = (systemId: string) => systemById.get(systemId)?.complexityFactor ?? 1;

/* ---------- 1. 人员 ---------- */

function genPersons(rng: Rng): Person[] {
  const persons: Person[] = [];
  const usedNames = new Set<string>(["李明", "王小坤", "赵国栋"]);
  const uniqueName = (): string => {
    for (let i = 0; i < 40; i++) {
      const n = pick(rng, SURNAMES) + pick(rng, GIVEN_NAMES);
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
    const n = pick(rng, SURNAMES) + pick(rng, GIVEN_NAMES) + `${randInt(rng, 2, 9)}`;
    usedNames.add(n);
    return n;
  };

  let serial = 1;
  for (const office of OFFICES) {
    const sys = systemsByOffice.get(office.officeId)!;
    const roleQuota: Array<[Person["role"], number]> = [
      ["开发", 35],
      ["测试", 9],
      ["运维", 6],
    ];
    for (const [role, quota] of roleQuota) {
      for (let i = 0; i < quota; i++) {
        const primary = sys[i % sys.length];
        const systemIds = [primary.systemId];
        if (chance(rng, 0.4)) {
          const second = pick(rng, sys);
          if (second.systemId !== primary.systemId) systemIds.push(second.systemId);
        }
        persons.push({
          personId: `P${`${serial}`.padStart(3, "0")}`,
          name: uniqueName(),
          officeId: office.officeId,
          systemIds,
          role,
          joinDate: `${randInt(rng, 2016, 2025)}-${`${randInt(rng, 1, 12)}`.padStart(2, "0")}-15`,
          active: !chance(rng, 0.06),
        });
        serial += 1;
      }
    }
  }

  // 固定身份（剧情锚点）：替换对应处室的三个开发名额
  const fixSpec = [
    { ...FIXED_PERSONS.projectOwner },
    { ...FIXED_PERSONS.ic },
    { ...FIXED_PERSONS.bigCommitter },
  ];
  for (const fx of fixSpec) {
    const idx = persons.findIndex((p) => p.officeId === fx.officeId && p.role === "开发" && !fixSpec.some((f) => f.personId === p.personId));
    persons[idx] = {
      personId: fx.personId,
      name: fx.name,
      officeId: fx.officeId,
      systemIds: [...fx.systemIds],
      role: "开发",
      joinDate: "2020-06-15",
      active: true,
    };
  }
  return persons;
}

/* ---------- 2. 迭代（双周） ---------- */

function genIterations(): Iteration[] {
  const out: Iteration[] = [];
  let start = "2025-08-04";
  let n = 1;
  while (start <= ANCHOR) {
    const end = addDays(start, 13);
    out.push({ iterationId: `IT-${`${n}`.padStart(2, "0")}`, name: `迭代 ${n}`, startDate: start, endDate: end });
    start = addDays(start, 14);
    n += 1;
  }
  return out;
}

/* ---------- 3. 上线版本（发布列车） ---------- */

function genReleases(rng: Rng): Release[] {
  const out: Release[] = [];
  for (const sys of SYSTEMS) {
    let d = addDays(DATA_START, randInt(rng, 5, 30));
    let n = 1;
    while (d <= ANCHOR) {
      out.push({
        releaseId: `${sys.systemId}-R${`${n}`.padStart(2, "0")}`,
        systemId: sys.systemId,
        officeId: sys.officeId,
        releaseDate: d,
        reqIds: [],
      });
      d = addDays(d, randInt(rng, 24, 38));
      n += 1;
    }
  }
  return out;
}

/* ---------- 4. 需求 ---------- */

const STAGE_SEQ: DoneStage[] = ["接收", "分析", "排期", "开发", "INT测试", "UAT"];
const STAGE_MEDIAN: Record<DoneStage, number> = {
  接收: 2,
  分析: 7,
  排期: 8,
  开发: 18,
  INT测试: 8,
  UAT: 5,
  待上线: 7,
};

const REQ_OBJECTS = [
  "对账文件", "批量任务", "利率参数", "客户信息视图", "审批流程", "额度校验",
  "报文接口", "风控规则", "清算通道", "账单查询", "签约流程", "回单打印",
  "限额管理", "预警推送", "台账报表", "灰度开关", "凭证要素", "费用计提",
];
const REQ_VERBS = ["优化", "改造", "新增", "支持", "对接", "迁移", "重构", "整改"];

/** 按期概率（控制按期完成率的处室差异与剧情 1 的月度下滑） */
function pOnTime(officeId: string, month: string): number {
  const base = 0.55 + capOf(officeId) * 0.28;
  if (officeId === SCENARIO.backlogOfficeId) {
    return Math.max(0.6, base - (monthIndex(month) / 12) * 0.13);
  }
  return base;
}

interface ReqGenContext {
  releasesBySystem: Map<string, Release[]>;
  iterations: Iteration[];
  devsBySystem: Map<string, Person[]>;
}

function iterationCovering(iterations: Iteration[], date: string): Iteration {
  const it = iterations.find((i) => date >= i.startDate && date <= i.endDate);
  return it ?? iterations[iterations.length - 1];
}

function makeSubReq(
  rng: Rng,
  ctx: ReqGenContext,
  reqId: string,
  main: MainRequirement,
  sys: SystemInfo,
  submittedAt: string,
): Requirement {
  const office = officeById.get(sys.officeId)!;
  const officeFactor = 1 / office.capabilityFactor;
  // 剧情 1：数据智能处更高的搁置概率与更长的搁置倍数
  const isBadOffice = sys.officeId === SCENARIO.backlogOfficeId;
  const stalled = chance(rng, isBadOffice ? 0.24 : 0.09);
  const stallStage: DoneStage = pick(rng, ["排期", "开发"] as const);
  const stallMult = stalled ? randFloat(rng, isBadOffice ? 5 : 3.5, isBadOffice ? 12 : 8) : 1;

  const durations: Partial<Record<DoneStage, number>> = {};
  for (const s of STAGE_SEQ) {
    let f = officeFactor;
    if (s === "开发" || s === "INT测试") f *= sys.complexityFactor;
    if (stalled && s === stallStage) f *= stallMult;
    durations[s] = Math.max(1, Math.round(logNormal(rng, Math.log(STAGE_MEDIAN[s]), 0.55) * f));
  }

  const stageDoneAt: Partial<Record<DoneStage, string>> = {};
  let cursor = submittedAt;
  let stage: Requirement["stage"] = "已上线";
  let stageEnteredAt = submittedAt;
  for (const s of STAGE_SEQ) {
    const done = addDays(cursor, durations[s]!);
    if (done > ANCHOR) {
      stage = s;
      stageEnteredAt = cursor;
      break;
    }
    stageDoneAt[s] = done;
    cursor = done;
  }

  // UAT 完成后进入"待上线"，对齐系统发布列车
  let releasedAt: string | undefined;
  let releaseId: string | undefined;
  if (stageDoneAt["UAT"]) {
    const uatDone = stageDoneAt["UAT"];
    const trains = ctx.releasesBySystem.get(sys.systemId) ?? [];
    const train = trains.find((r) => r.releaseDate >= addDays(uatDone, 1));
    if (train) {
      stageDoneAt["待上线"] = train.releaseDate;
      releasedAt = train.releaseDate;
      releaseId = train.releaseId;
      stage = "已上线";
      stageEnteredAt = train.releaseDate;
      train.reqIds.push(reqId);
    } else {
      stage = "待上线";
      stageEnteredAt = uatDone;
    }
  }

  const intDoneAt = stageDoneAt["INT测试"];
  // 计划 INT 完成：已完成者按 pOnTime 控制按期与否；未完成者按期望工期排计划
  let intPlannedAt: string;
  if (intDoneAt) {
    const onTime = chance(rng, pOnTime(sys.officeId, monthOf(intDoneAt)));
    intPlannedAt = onTime ? addDays(intDoneAt, randInt(rng, 0, 7)) : addDays(intDoneAt, -randInt(rng, 1, 20));
    if (intPlannedAt < addDays(submittedAt, 7)) intPlannedAt = addDays(submittedAt, 7);
  } else {
    const lead = STAGE_SEQ.filter((s) => s !== "UAT").reduce((a, s) => a + STAGE_MEDIAN[s], 0);
    intPlannedAt = addDays(submittedAt, Math.round(lead * officeFactor * randFloat(rng, 0.95, 1.25)));
  }

  const devDone = stageDoneAt["开发"];
  const devStart = stageDoneAt["排期"];
  const mergedAt = devDone ? addDays(devDone, randInt(rng, 0, 2)) : undefined;
  const plannedMergeAt = addDays(intPlannedAt, -Math.max(3, Math.round(STAGE_MEDIAN["INT测试"] * officeFactor)));
  const iteration = iterationCovering(ctx.iterations, plannedMergeAt <= ANCHOR ? plannedMergeAt : ANCHOR);

  let devEffortDays = 0;
  if (devStart && devDone) devEffortDays = Math.max(1, Math.round(diffDays(devStart, devDone) * randFloat(rng, 0.5, 0.8) * 10) / 10);
  else if (stage === "开发") devEffortDays = Math.max(0.5, Math.round(diffDays(stageEnteredAt, ANCHOR) * 0.6 * 10) / 10);

  const devs = ctx.devsBySystem.get(sys.systemId) ?? [];
  const owner = devs.length ? pick(rng, devs) : undefined;

  return {
    reqId,
    parentId: main.mainId,
    title: `${sys.systemName}${pick(rng, REQ_OBJECTS)}${pick(rng, REQ_VERBS)}`,
    demandDept: main.demandDept,
    officeId: sys.officeId,
    systemId: sys.systemId,
    ownerId: owner?.personId ?? "P001",
    priority: pick(rng, ["高", "中", "中", "低"] as const),
    stage,
    submittedAt,
    stageEnteredAt,
    stageDoneAt,
    intPlannedAt,
    intDoneAt,
    releasedAt,
    releaseId,
    iterationId: iteration.iterationId,
    plannedMergeAt,
    mergedAt,
    devEffortDays,
  };
}

/** 剧情 6：信贷核心改造项目，按预设环节分布构造 42 条子需求 */
function makeProjectReqs(rng: Rng, ctx: ReqGenContext, main: MainRequirement, startSerial: number): Requirement[] {
  const target: Array<[Requirement["stage"], number]> = [
    ["接收", 3], ["分析", 5], ["排期", 4], ["开发", 12], ["INT测试", 8], ["UAT", 4], ["待上线", 2], ["已上线", 4],
  ];
  const out: Requirement[] = [];
  let serial = startSerial;
  let riskOverdue = 0;
  let riskSoon = 0;
  for (const [stage, count] of target) {
    for (let i = 0; i < count; i++) {
      const sysId = pick(rng, PROJECT_XDHX.systemIds);
      const sys = systemById.get(sysId)!;
      const reqId = `REQ-${`${serial}`.padStart(4, "0")}`;
      serial += 1;

      // 当前环节停留：开发环节平均 18 天（瓶颈），其他环节 2~10 天
      const residence = stage === "开发" ? Math.max(4, Math.round(logNormal(rng, Math.log(18), 0.35))) : randInt(rng, 2, 10);
      const entered = addDays(ANCHOR, -residence);
      // 之前环节的耗时（倒推提出日期）
      const stageDoneAt: Partial<Record<DoneStage, string>> = {};
      const idx = stage === "已上线" ? STAGE_SEQ.length : STAGE_SEQ.indexOf(stage as DoneStage);
      const prior = STAGE_SEQ.slice(0, idx === -1 ? STAGE_SEQ.length : idx);
      const durs = prior.map((s) => Math.max(1, Math.round(STAGE_MEDIAN[s] * randFloat(rng, 0.7, 1.4))));
      const total = durs.reduce((a, b) => a + b, 0);
      const submittedAt = addDays(entered, -total);
      let cursor = submittedAt;
      prior.forEach((s, j) => {
        cursor = addDays(cursor, durs[j]);
        stageDoneAt[s] = cursor;
      });

      let releasedAt: string | undefined;
      let releaseId: string | undefined;
      let finalStage = stage;
      let stageEnteredAt = entered;
      if (stage === "已上线" || stage === "待上线") {
        const uatDone = stageDoneAt["UAT"] ?? addDays(entered, -1);
        const trains = ctx.releasesBySystem.get(sysId) ?? [];
        const train = stage === "已上线" ? trains.filter((r) => r.releaseDate >= uatDone).at(0) ?? trains.at(-1) : undefined;
        if (train) {
          stageDoneAt["待上线"] = train.releaseDate;
          releasedAt = train.releaseDate;
          releaseId = train.releaseId;
          finalStage = "已上线";
          stageEnteredAt = train.releaseDate;
          train.reqIds.push(reqId);
        } else {
          finalStage = "待上线";
          stageEnteredAt = uatDone;
        }
      }

      const intDoneAt = stageDoneAt["INT测试"];
      // 风险构造：3 条超期 + 2 条临期（在 开发/INT 环节里）
      let intPlannedAt: string;
      if (intDoneAt) {
        intPlannedAt = addDays(intDoneAt, randInt(rng, 0, 6));
      } else if ((stage === "开发" || stage === "INT测试") && riskOverdue < 3) {
        intPlannedAt = addDays(ANCHOR, -randInt(rng, 3, 15));
        riskOverdue += 1;
      } else if ((stage === "开发" || stage === "INT测试") && riskSoon < 2) {
        intPlannedAt = addDays(ANCHOR, randInt(rng, 2, 6));
        riskSoon += 1;
      } else {
        intPlannedAt = addDays(ANCHOR, randInt(rng, 10, 45));
      }

      const devDone = stageDoneAt["开发"];
      const devStart = stageDoneAt["排期"];
      const mergedAt = devDone ? addDays(devDone, randInt(rng, 0, 2)) : undefined;
      const plannedMergeAt = addDays(intPlannedAt, -6);
      const devs = ctx.devsBySystem.get(sysId) ?? [];
      out.push({
        reqId,
        parentId: main.mainId,
        title: `${sys.systemName}${pick(rng, REQ_OBJECTS)}${pick(rng, REQ_VERBS)}`,
        demandDept: main.demandDept,
        officeId: sys.officeId,
        systemId: sysId,
        ownerId: devs.length ? pick(rng, devs).personId : FIXED_PERSONS.projectOwner.personId,
        priority: pick(rng, ["高", "高", "中"] as const),
        stage: finalStage,
        submittedAt,
        stageEnteredAt,
        stageDoneAt,
        intPlannedAt,
        intDoneAt,
        releasedAt,
        releaseId,
        projectId: PROJECT_XDHX.projectId,
        iterationId: iterationCovering(ctx.iterations, plannedMergeAt <= ANCHOR ? plannedMergeAt : ANCHOR).iterationId,
        plannedMergeAt,
        mergedAt,
        devEffortDays: devStart && devDone ? Math.max(1, Math.round(diffDays(devStart, devDone) * 0.65)) : stage === "开发" ? Math.round(residence * 0.6) : 0,
      });
    }
  }
  main.subCount = out.length;
  main.doneCount = out.filter((r) => r.stage === "已上线").length;
  return out;
}

function genRequirements(rng: Rng, ctx: ReqGenContext): { mains: MainRequirement[]; reqs: Requirement[] } {
  const mains: MainRequirement[] = [];
  const reqs: Requirement[] = [];
  let mainSerial = 1;
  let reqSerial = 1;

  for (const office of OFFICES) {
    const sysList = systemsByOffice.get(office.officeId)!;
    const mainCount = randInt(rng, 32, 40);
    for (let i = 0; i < mainCount; i++) {
      const mainId = `M-${`${mainSerial}`.padStart(3, "0")}`;
      mainSerial += 1;
      const createdAt = addDays(DATA_START, randInt(rng, -90, diffDays(DATA_START, ANCHOR) - 20));
      const main: MainRequirement = {
        mainId,
        title: `${pick(rng, DEMAND_DEPTS)}${pick(rng, REQ_OBJECTS)}专项`,
        demandDept: pick(rng, DEMAND_DEPTS),
        leadOfficeId: office.officeId,
        createdAt: createdAt < DATA_START ? createdAt : createdAt,
        subCount: 0,
        doneCount: 0,
      };
      const subCount = randInt(rng, 4, 12);
      for (let j = 0; j < subCount; j++) {
        const sys = pick(rng, sysList);
        const submittedAt = addDays(main.createdAt, randInt(rng, 0, 45));
        if (submittedAt > addDays(ANCHOR, -3)) continue;
        const reqId = `REQ-${`${reqSerial}`.padStart(4, "0")}`;
        reqSerial += 1;
        reqs.push(makeSubReq(rng, ctx, reqId, main, sys, submittedAt < DATA_START ? submittedAt : submittedAt));
        main.subCount += 1;
      }
      main.doneCount = reqs.filter((r) => r.parentId === mainId && r.stage === "已上线").length;
      mains.push(main);
    }
  }

  // 剧情 6：信贷核心改造项目
  const projMain: MainRequirement = {
    mainId: "M-XDHX",
    title: "信贷核心系统改造工程",
    demandDept: "公司金融部",
    leadOfficeId: "O1",
    createdAt: "2026-01-12",
    subCount: 0,
    doneCount: 0,
  };
  const projReqs = makeProjectReqs(rng, ctx, projMain, reqSerial);
  mains.push(projMain);
  reqs.push(...projReqs);

  return { mains, reqs };
}

/* ---------- 5. 代码提交 ---------- */

interface DevWindow {
  reqId: string;
  start: string;
  end: string;
}

function genCommits(
  rng: Rng,
  persons: Person[],
  reqs: Requirement[],
): CommitDailyFact[] {
  // 每个系统的"开发中需求窗口"（用于把提交挂到需求上）
  const winBySystem = new Map<string, DevWindow[]>();
  for (const r of reqs) {
    const start = r.stageDoneAt["排期"] ?? (r.stage === "开发" ? r.stageEnteredAt : undefined);
    if (!start) continue;
    const end = r.stageDoneAt["开发"] ?? ANCHOR;
    const list = winBySystem.get(r.systemId) ?? [];
    list.push({ reqId: r.reqId, start, end });
    winBySystem.set(r.systemId, list);
  }

  const rows: CommitDailyFact[] = [];
  const days = eachDay(DATA_START, ANCHOR).filter(isWorkday);

  for (const person of persons) {
    const pRng = createRng(`person-commit:${person.personId}`);
    const affinity = randFloat(pRng, 0.7, 1.3);
    const baseP = person.role === "开发" ? 0.6 : person.role === "测试" ? 0.28 : 0.2;
    // 离职人员：事实止于离开日
    const leaveDate = person.active ? ANCHOR : addDays(DATA_START, randInt(pRng, 60, 240));

    for (const date of days) {
      if (date > leaveDate) break;
      if (!chance(pRng, Math.min(0.92, baseP * affinity))) continue;
      const systemId = person.systemIds.length > 1 && chance(pRng, 0.3) ? person.systemIds[1] : person.systemIds[0];
      const sys = systemById.get(systemId)!;
      const count = 1 + poisson(pRng, person.role === "开发" ? 1.3 : 0.5);
      const reverts = chance(pRng, 0.05) ? 1 : 0;
      const wins = winBySystem.get(systemId) ?? [];
      const candidates = wins.filter((w) => date >= w.start && date <= w.end);
      const reqId = candidates.length && chance(pRng, 0.75) ? pick(pRng, candidates).reqId : undefined;
      const { pLarge, sizeFactor } = commitBehaviorOf(person, sys);
      const details = genDayCommits({ date, personId: person.personId, systemId, role: person.role, count, pLarge, sizeFactor, reqId });
      rows.push(
        aggregateDay(details, {
          date,
          personId: person.personId,
          officeId: person.officeId,
          systemId,
          reqId,
          revertCommits: reverts,
        }),
      );
    }
  }
  void rng;
  return rows;
}

/* ---------- 6. MR ---------- */

const VIOLATION_TYPES = ["直接向主干提交", "未走 Feature 分支", "跨需求混合合并", "评审未通过强制合入"];

function genMrs(rng: Rng, reqs: Requirement[], persons: Person[]): MrFact[] {
  const out: MrFact[] = [];
  let n = 1;
  const devsByOffice = new Map<string, Person[]>();
  for (const p of persons) {
    if (p.role !== "开发") continue;
    const l = devsByOffice.get(p.officeId) ?? [];
    l.push(p);
    devsByOffice.set(p.officeId, l);
  }
  for (const r of reqs) {
    if (!r.mergedAt || r.mergedAt > ANCHOR) continue;
    const cnt = 1 + poisson(rng, 0.8);
    const devStart = r.stageDoneAt["排期"] ?? r.submittedAt;
    for (let i = 0; i < cnt; i++) {
      const mergedAt = i === cnt - 1 ? r.mergedAt : addDays(devStart, randInt(rng, 1, Math.max(2, diffDays(devStart, r.mergedAt))));
      const pViolate = 0.14 / capOf(r.officeId);
      const compliant = !chance(rng, Math.min(0.3, pViolate));
      out.push({
        mrId: `MR-${`${n}`.padStart(5, "0")}`,
        systemId: r.systemId,
        officeId: r.officeId,
        reqId: r.reqId,
        authorId: r.ownerId,
        mergedAt: mergedAt <= ANCHOR ? mergedAt : ANCHOR,
        sourceBranch: `feature/${r.reqId}`,
        targetBranch: compliant ? "int" : "master",
        compliant,
        violationType: compliant ? undefined : pick(rng, VIOLATION_TYPES),
      });
      n += 1;
    }
  }
  // 技术优化类 MR（无需求关联）
  for (const sys of SYSTEMS) {
    const devs = devsByOffice.get(sys.officeId) ?? [];
    for (const m of eachDay(DATA_START, ANCHOR).filter((d) => d.endsWith("-15"))) {
      const cnt = poisson(rng, 1.2);
      for (let i = 0; i < cnt; i++) {
        const compliant = !chance(rng, 0.1);
        out.push({
          mrId: `MR-${`${n}`.padStart(5, "0")}`,
          systemId: sys.systemId,
          officeId: sys.officeId,
          authorId: devs.length ? pick(rng, devs).personId : "P001",
          mergedAt: addDays(m, randInt(rng, -10, 10)),
          sourceBranch: "feature/tech-opt",
          targetBranch: compliant ? "int" : "master",
          compliant,
          violationType: compliant ? undefined : pick(rng, VIOLATION_TYPES),
        });
        n += 1;
      }
    }
  }
  return out.filter((m) => m.mergedAt >= DATA_START && m.mergedAt <= ANCHOR);
}

/* ---------- 7. AI 使用 ---------- */

const OFFICE_AI_FACTOR: Record<string, number> = { O1: 1.05, O2: 1.0, O3: 0.85, O4: 0.95, O5: 1.35, O6: 1.1 };

function genAiUsage(persons: Person[]): AiUsageFact[] {
  const rows: AiUsageFact[] = [];
  const days = eachDay(DATA_START, ANCHOR).filter(isWorkday);
  for (const person of persons) {
    const pRng = createRng(`person-ai:${person.personId}`);
    const isIc = person.personId === FIXED_PERSONS.ic.personId;
    const affinity = isIc ? 1.05 : randFloat(pRng, 0.35, 1.1);
    const officeF = OFFICE_AI_FACTOR[person.officeId] ?? 1;
    const leaveDate = person.active ? ANCHOR : addDays(DATA_START, randInt(pRng, 60, 240));

    for (const date of days) {
      if (date > leaveDate) break;
      // 是否为编码日（产生"总新增代码量"）
      if (!chance(pRng, person.role === "开发" ? 0.62 : 0.3)) continue;
      const mi = monthIndex(monthOf(date));
      const trend = 0.75 + mi * 0.032;
      const useAi = chance(pRng, Math.min(0.95, 0.5 * officeF * affinity * trend));

      const row: AiUsageFact = {
        date,
        personId: person.personId,
        officeId: person.officeId,
        usedCompletion: false,
        usedChat: false,
        genCount: 0, genLines: 0, genChars: 0,
        acceptCount: 0, acceptLines: 0, acceptChars: 0,
        chats: 0, commands: 0, contextRefs: 0, postChatOps: 0,
        aiLines: 0,
        newLines: 0,
      };

      if (useAi) {
        const acceptRate = Math.min(0.62, Math.max(0.12, 0.16 + affinity * 0.2 + (person.officeId === SCENARIO.aiStarOfficeId ? 0.08 : 0) + mi * 0.008 + (isIc ? 0.06 : 0)));
        if (chance(pRng, 0.92)) {
          row.usedCompletion = true;
          row.genCount = Math.max(5, Math.round(logNormal(pRng, Math.log(70), 0.6)));
          row.genLines = Math.round(row.genCount * randFloat(pRng, 1.5, 2.6));
          row.genChars = row.genLines * randInt(pRng, 32, 46);
          row.acceptCount = Math.min(row.genCount, Math.round(row.genCount * acceptRate * randFloat(pRng, 0.9, 1.1)));
          row.acceptLines = Math.min(row.genLines, Math.round(row.genLines * acceptRate * randFloat(pRng, 0.85, 1.05)));
          row.acceptChars = Math.round(row.acceptLines * (row.genChars / Math.max(1, row.genLines)));
        }
        if (chance(pRng, 0.62)) {
          row.usedChat = true;
          row.chats = 2 + poisson(pRng, 6);
          row.commands = Math.round(row.chats * randFloat(pRng, 0.15, 0.45));
          row.contextRefs = Math.round(row.chats * randFloat(pRng, 0.35, 0.75));
          row.postChatOps = Math.round(row.chats * randFloat(pRng, 0.25, 0.6));
        }
        row.aiLines = row.acceptLines + Math.round(row.chats * randFloat(pRng, 2, 5));
      }

      const genRate = Math.min(0.5, Math.max(0.08, 0.1 + affinity * 0.16 + (person.officeId === SCENARIO.aiStarOfficeId ? 0.13 : 0) + mi * 0.006));
      row.newLines = row.aiLines > 0 ? Math.max(row.aiLines, Math.round(row.aiLines / genRate)) : Math.max(20, Math.round(logNormal(pRng, Math.log(130), 0.7)));
      rows.push(row);
    }
  }
  return rows;
}

/* ---------- 8. 流水线 ---------- */

const FAILURE_CATEGORIES = ["编译失败", "单元测试失败", "代码扫描不通过", "部署超时", "环境异常", "依赖拉取失败"];

function genPipelines(): Pipeline[] {
  const out: Pipeline[] = [];
  for (const sys of SYSTEMS) {
    const defs: Array<[Pipeline["env"], Pipeline["category"]]> = [
      ["测试", "构建"],
      ["测试", "质量检查"],
      ["预发", "部署"],
      ["生产", "部署"],
    ];
    defs.forEach(([env, category], i) => {
      out.push({
        pipelineId: `PL-${sys.systemId}-${i + 1}`,
        name: `${sys.systemName}-${env}-${category}`,
        systemId: sys.systemId,
        officeId: sys.officeId,
        env,
        category,
      });
    });
  }
  return out;
}

function genPipelineRuns(rng: Rng, pipelines: Pipeline[], persons: Person[]): PipelineRunFact[] {
  const rows: PipelineRunFact[] = [];
  const devsByOffice = new Map<string, Person[]>();
  for (const p of persons) {
    const l = devsByOffice.get(p.officeId) ?? [];
    l.push(p);
    devsByOffice.set(p.officeId, l);
  }
  const days = eachDay(DATA_START, ANCHOR).filter(isWorkday);
  let n = 1;

  for (const pl of pipelines) {
    const sys = systemById.get(pl.systemId)!;
    const cap = capOf(pl.officeId);
    for (const date of days) {
      const lambda = pl.env === "测试" ? (pl.category === "构建" ? 1.6 : 0.7) : pl.env === "预发" ? 0.35 : 0.2;
      const cnt = poisson(rng, lambda);
      let lastFailIdx: number | null = null;
      for (let i = 0; i < cnt; i++) {
        let pSuccess = pl.env === "测试" ? 0.82 + cap * 0.05 : pl.env === "预发" ? 0.9 : 0.955;
        // 剧情 2 联动：支付网关近 2 个月测试流水线成功率走低
        if (pl.systemId === SCENARIO.qualityBadSystemId && pl.env === "测试" && date >= "2026-06-15") pSuccess -= 0.14;
        const success = chance(rng, pSuccess);
        const 拉取 = Math.round(randFloat(rng, 1, 3) * 10) / 10;
        const 构建 = Math.round(logNormal(rng, Math.log(8), 0.5) * sys.complexityFactor * 10) / 10;
        const 测试 = Math.round(logNormal(rng, Math.log(pl.category === "质量检查" ? 10 : 5), 0.55) * 10) / 10;
        const 部署 = pl.env === "测试" ? Math.round(randFloat(rng, 1, 4) * 10) / 10 : pl.env === "预发" ? Math.round(randFloat(rng, 3, 8) * 10) / 10 : Math.round(randFloat(rng, 6, 15) * 10) / 10;
        const stageMinutes = { 拉取, 构建, 测试, 部署 };
        const durationMin = Math.round((拉取 + 构建 + 测试 + 部署) * 10) / 10;
        const month = monthOf(date);
        // 剧情 3：2026-04 核心系统处生产回滚尖峰
        const pRollback = pl.env === "生产" && success
          ? month === SCENARIO.rollbackSpikeMonth && pl.officeId === SCENARIO.rollbackSpikeOfficeId
            ? 0.14
            : 0.018
          : 0;
        const isRollback = chance(rng, pRollback);
        const devs = devsByOffice.get(pl.officeId) ?? [];
        const row: PipelineRunFact = {
          runId: `RUN-${`${n}`.padStart(6, "0")}`,
          pipelineId: pl.pipelineId,
          systemId: pl.systemId,
          officeId: pl.officeId,
          env: pl.env,
          date,
          time: `${`${randInt(rng, 9, 21)}`.padStart(2, "0")}:${`${randInt(rng, 0, 59)}`.padStart(2, "0")}`,
          success,
          stageMinutes,
          durationMin,
          isRollback,
          triggeredBy: devs.length ? pick(rng, devs).personId : "P001",
          failureCategory: success ? undefined : pick(rng, FAILURE_CATEGORIES),
        };
        if (!success) {
          lastFailIdx = rows.length;
        } else if (lastFailIdx !== null) {
          // 失败 → 本次成功的修复间隔
          rows[lastFailIdx].fixHours = Math.round(Math.min(72, Math.max(0.5, logNormal(rng, Math.log(4), 0.9))) * 10) / 10;
          lastFailIdx = null;
        }
        rows.push(row);
        n += 1;
      }
    }
  }
  return rows;
}

/* ---------- 9. 质检快照 ---------- */

function genQualitySnapshots(rng: Rng): QualitySnapshotFact[] {
  const rows: QualitySnapshotFact[] = [];
  const weeks: string[] = [];
  let w = weekStartOf(DATA_START);
  while (w <= ANCHOR) {
    weeks.push(w);
    w = addDays(w, 7);
  }

  for (const sys of SYSTEMS) {
    const sRng = createRng(`quality:${sys.systemId}`);
    const cap = capOf(sys.officeId);
    const locBase = Math.round((60000 + sRng() * 350000) * sys.complexityFactor);
    const density0 = (1.6 + sRng() * 2.6) * sys.complexityFactor / cap;
    const covBase = Math.min(78, Math.max(24, 26 + cap * 28 + sRng() * 12));
    const dupBase = Math.min(16, Math.max(1.5, 2.5 + (sys.complexityFactor - 0.8) * 9 + sRng() * 3));
    const isBad = sys.systemId === SCENARIO.qualityBadSystemId;

    weeks.forEach((weekStart, wi) => {
      const growth = 1 + wi * 0.0018;
      for (const branch of ["int", "npd"] as const) {
        const loc = Math.round(locBase * growth * (branch === "npd" ? 0.97 : 1));
        // 剧情 2：支付网关问题密度线性攀升至 9.8/kloc
        let density = density0;
        if (isBad) {
          const t = Math.max(0, wi - (weeks.length - 24)) / 24;
          density = density0 + t * (9.8 - density0);
        }
        const total = Math.round((loc / 1000) * density * randFloat(sRng, 0.96, 1.04));
        const smell = Math.round(total * 0.7);
        const bug = Math.round(total * 0.19);
        const vuln = Math.max(0, total - smell - bug);
        const isLatest = wi === weeks.length - 1;
        const blocker = isBad && branch === "int" && isLatest ? 2 : poisson(sRng, total * 0.0015);
        const critical = Math.round(total * 0.07);
        const major = Math.round(total * 0.45);
        const minor = Math.max(0, total - blocker - critical - major);
        const newLoc = Math.round(loc * 0.0018 * randFloat(sRng, 0.5, 1.8));
        const gateFail = (isBad && branch === "int" && wi >= weeks.length - 8) || blocker > 2 || (covBase < 32 && chance(sRng, 0.4)) || chance(sRng, 0.05);
        rows.push({
          weekStart,
          systemId: sys.systemId,
          officeId: sys.officeId,
          branch,
          loc,
          newLoc,
          bug,
          vuln,
          smell,
          blocker,
          critical,
          major,
          minor,
          resolvedInWeek: Math.round(total * (0.03 + sRng() * 0.05) * cap),
          newIssuesInWeek: Math.round((newLoc / 1000) * density * 0.8) + poisson(sRng, 2),
          coverageLine: Math.round((covBase + Math.sin(wi / 5) * 2 + sRng() * 2 - (isBad ? Math.max(0, wi - (weeks.length - 24)) * 0.3 : 0)) * 10) / 10,
          coverageBranch: Math.round((covBase - 8 + sRng() * 2) * 10) / 10,
          duplication: Math.round((dupBase + sRng() * 1.5 + (isBad ? Math.max(0, wi - (weeks.length - 24)) * 0.08 : 0)) * 10) / 10,
          techDebtHours: Math.round(smell * (0.4 + sRng() * 0.2)),
          gatePassed: !gateFail,
          hotspots: Math.round(loc / 25000) + poisson(sRng, 3),
          hotspotsReviewed: 0,
          });
        const last = rows[rows.length - 1];
        last.hotspotsReviewed = Math.min(last.hotspots, Math.round(last.hotspots * (0.35 + cap * 0.35 * sRng() + 0.2)));
      }
    });
  }
  return rows;
}

/* ---------- 10. 缺陷 ---------- */

const DEFECT_TITLES = [
  "交易金额计算错误", "页面响应缓慢", "批量任务中断", "数据不一致", "接口超时",
  "文件导出失败", "权限校验异常", "页面显示错乱", "流程无法提交", "报表数据缺失",
  "重复扣款", "短信通知未发送", "字段截断", "并发死锁", "缓存未刷新",
];

function pickSeverity(rng: Rng): DefectSeverity {
  const x = rng();
  if (x < 0.04) return "阻断";
  if (x < 0.22) return "严重";
  if (x < 0.77) return "一般";
  return "轻微";
}

function genDefects(rng: Rng, reqs: Requirement[], releases: Release[], persons: Person[]): DefectFact[] {
  const out: DefectFact[] = [];
  let n = 1;
  const devsBySystem = new Map<string, Person[]>();
  for (const p of persons) {
    for (const s of p.systemIds) {
      const l = devsBySystem.get(s) ?? [];
      l.push(p);
      devsBySystem.set(s, l);
    }
  }
  const push = (base: Omit<DefectFact, "defectId" | "status" | "resolvedAt" | "assigneeId">) => {
    const age = diffDays(base.createdAt, ANCHOR);
    const resolved = chance(rng, age > 30 ? 0.9 : age > 7 ? 0.65 : 0.35);
    let status: DefectStatus;
    let resolvedAt: string | undefined;
    if (resolved) {
      status = chance(rng, 0.68) ? "已关闭" : "已解决";
      resolvedAt = addDays(base.createdAt, Math.min(age, Math.max(1, Math.round(logNormal(rng, Math.log(5), 0.8)))));
    } else {
      status = chance(rng, 0.5) ? "新建" : chance(rng, 0.85) ? "处理中" : "重新打开";
    }
    const devs = devsBySystem.get(base.systemId) ?? [];
    out.push({
      ...base,
      defectId: `DEF-${`${n}`.padStart(5, "0")}`,
      status,
      resolvedAt,
      assigneeId: devs.length ? pick(rng, devs).personId : "P001",
    });
    n += 1;
  };

  // 上线后缺陷（挂版本，来源=回音壁/生产监控）—— 上线需求缺陷率的分子
  for (const rel of releases) {
    if (!rel.reqIds.length) continue;
    const sys = systemById.get(rel.systemId)!;
    const lambda = 0.55 * sys.complexityFactor / capOf(rel.officeId) * Math.min(2.2, rel.reqIds.length / 3);
    const cnt = poisson(rng, lambda);
    for (let i = 0; i < cnt; i++) {
      const createdAt = addDays(rel.releaseDate, randInt(rng, 0, 13));
      if (createdAt > ANCHOR) continue;
      push({
        systemId: rel.systemId,
        officeId: rel.officeId,
        reqId: pick(rng, rel.reqIds),
        releaseId: rel.releaseId,
        title: pick(rng, DEFECT_TITLES),
        severity: pickSeverity(rng),
        source: chance(rng, 0.7) ? "回音壁" : "生产监控",
        createdAt,
      });
    }
  }

  // 测试期缺陷（INT/UAT）
  for (const r of reqs) {
    const intStart = r.stageDoneAt["开发"];
    if (!intStart) continue;
    const intEnd = r.stageDoneAt["UAT"] ?? ANCHOR;
    const lambda = 0.8 * cplxOf(r.systemId) / capOf(r.officeId);
    const cnt = poisson(rng, lambda);
    for (let i = 0; i < cnt; i++) {
      const span = Math.max(1, diffDays(intStart, intEnd));
      const createdAt = addDays(intStart, randInt(rng, 0, span));
      if (createdAt > ANCHOR) continue;
      push({
        systemId: r.systemId,
        officeId: r.officeId,
        reqId: r.reqId,
        title: pick(rng, DEFECT_TITLES),
        severity: pickSeverity(rng),
        source: chance(rng, 0.72) ? "INT测试" : "UAT",
        createdAt,
      });
    }
  }
  return out;
}

/* ---------- 11. 测试用例与执行 ---------- */

function genTestData(rng: Rng): { cases: TestCaseFact[]; runs: TestRunFact[] } {
  const cases: TestCaseFact[] = [];
  const runs: TestRunFact[] = [];
  let cn = 1;
  let rn = 1;
  for (const sys of SYSTEMS) {
    const cap = capOf(sys.officeId);
    // 存量用例（窗口前创建）
    const stock = Math.round((110 + rng() * 260) * sys.complexityFactor);
    for (let i = 0; i < stock; i++) {
      cases.push({
        caseId: `TC-${`${cn}`.padStart(5, "0")}`,
        systemId: sys.systemId,
        officeId: sys.officeId,
        priority: pick(rng, ["P0", "P1", "P1", "P2", "P2", "P2", "P3"] as const),
        automated: chance(rng, 0.5),
        createdAt: addDays(DATA_START, -randInt(rng, 10, 720)),
      });
      cn += 1;
    }
    // 窗口内新增
    for (const d of eachDay(DATA_START, ANCHOR)) {
      if (!isWorkday(d)) continue;
      const cnt = poisson(rng, 0.32 * cap);
      for (let i = 0; i < cnt; i++) {
        cases.push({
          caseId: `TC-${`${cn}`.padStart(5, "0")}`,
          systemId: sys.systemId,
          officeId: sys.officeId,
          priority: pick(rng, ["P0", "P1", "P1", "P2", "P2", "P3"] as const),
          automated: chance(rng, 0.62),
          createdAt: d,
        });
        cn += 1;
      }
    }
    // 自动化轮次（周 1~3 轮）
    const totalOfSys = cases.filter((c) => c.systemId === sys.systemId).length;
    let w2 = weekStartOf(DATA_START);
    while (w2 <= ANCHOR) {
      const roundCnt = 1 + poisson(rng, 1.1);
      for (let i = 0; i < roundCnt; i++) {
        const date = addDays(w2, randInt(rng, 0, 4));
        if (date > ANCHOR) continue;
        const executed = Math.max(20, Math.round(totalOfSys * 0.45 * randFloat(rng, 0.6, 1.05)));
        let passRate = Math.min(0.995, 0.88 + cap * 0.06 - (sys.complexityFactor - 1) * 0.05);
        if (sys.systemId === SCENARIO.qualityBadSystemId && date >= "2026-06-01") passRate -= 0.07;
        const passed = Math.round(executed * randFloat(rng, passRate - 0.02, Math.min(0.998, passRate + 0.02)));
        runs.push({
          runId: `TR-${`${rn}`.padStart(5, "0")}`,
          systemId: sys.systemId,
          officeId: sys.officeId,
          date,
          executed,
          passed: Math.min(executed, passed),
          failed: Math.max(0, executed - Math.min(executed, passed)),
          durationMin: Math.round(executed * (0.22 + sys.complexityFactor * 0.14) * randFloat(rng, 0.85, 1.2)),
        });
        rn += 1;
      }
      w2 = addDays(w2, 7);
    }
  }
  return { cases, runs };
}

/* ---------- 12. 回音壁工单 ---------- */

const TICKET_CATEGORIES = ["功能异常", "数据问题", "性能问题", "使用咨询", "权限申请"] as const;

function genTickets(rng: Rng, persons: Person[]): TicketFact[] {
  const out: TicketFact[] = [];
  let n = 1;
  const staffByOffice = new Map<string, Person[]>();
  for (const p of persons) {
    if (p.role === "测试") continue;
    const l = staffByOffice.get(p.officeId) ?? [];
    l.push(p);
    staffByOffice.set(p.officeId, l);
  }
  for (const sys of SYSTEMS) {
    const cap = capOf(sys.officeId);
    const critF = sys.criticality === "核心" ? 1.5 : sys.criticality === "重要" ? 1 : 0.65;
    for (const date of eachDay(DATA_START, ANCHOR)) {
      const lambda = (isWorkday(date) ? 0.42 : 0.1) * critF;
      const cnt = poisson(rng, lambda);
      for (let i = 0; i < cnt; i++) {
        const hour = randInt(rng, 8, 19);
        const createdAt = `${date} ${`${hour}`.padStart(2, "0")}:${`${randInt(rng, 0, 59)}`.padStart(2, "0")}`;
        const ageDays = diffDays(date, ANCHOR);
        const responded = ageDays > 1 || chance(rng, 0.7);
        const responseHours = responded ? Math.round(Math.min(48, logNormal(rng, Math.log(4.4 - cap * 2), 0.8)) * 10) / 10 : undefined;
        const resolved = responded && (ageDays > 3 ? chance(rng, 0.95) : chance(rng, 0.5));
        const resolveHours = resolved ? Math.round(Math.min(120, Math.max(responseHours ?? 0.5, logNormal(rng, Math.log(7.5), 0.85) * sys.complexityFactor / cap)) * 10) / 10 : undefined;
        const category = pick(rng, TICKET_CATEGORIES);
        const staff = staffByOffice.get(sys.officeId) ?? [];
        out.push({
          ticketId: `EW-${`${n}`.padStart(5, "0")}`,
          systemId: sys.systemId,
          officeId: sys.officeId,
          title: `${sys.systemName}${category}反馈`,
          category,
          createdAt,
          firstRespondedAt: responseHours !== undefined ? `${date} ${`${Math.min(23, hour + Math.ceil(responseHours))}`.padStart(2, "0")}:00` : undefined,
          resolvedAt: resolveHours !== undefined ? addDays(date, Math.floor(resolveHours / 24)) : undefined,
          responseHours,
          resolveHours,
          isTimeout: (resolveHours ?? 0) > 10,
          assigneeId: staff.length ? pick(rng, staff).personId : "P001",
        });
        n += 1;
      }
    }
  }
  return out;
}

/* ---------- 13. 告警与健康度 ---------- */

function genAlertHealth(rng: Rng): AlertHealthFact[] {
  const out: AlertHealthFact[] = [];
  for (const sys of SYSTEMS) {
    const critF = sys.criticality === "核心" ? 1.4 : sys.criticality === "重要" ? 1 : 0.6;
    const base = 95 - (sys.complexityFactor - 0.8) * 8;
    for (const date of eachDay(DATA_START, ANCHOR)) {
      const bad = sys.systemId === SCENARIO.qualityBadSystemId && date >= "2026-06-15";
      const critical = poisson(rng, 0.035 * critF + (bad ? 0.08 : 0));
      const major = poisson(rng, 0.22 * critF + (bad ? 0.5 : 0));
      const minor = poisson(rng, 0.85 * critF);
      const health = Math.max(55, Math.min(100, Math.round(base - critical * 8 - major * 2.5 - minor * 0.5 + randFloat(rng, -2, 3) - (bad ? 6 : 0))));
      out.push({ date, systemId: sys.systemId, officeId: sys.officeId, critical, major, minor, healthScore: health });
    }
  }
  return out;
}

/* ---------- 汇装 ---------- */

export function buildMockData(): MockData {
  const rng = createRng("dev-effectiveness-dashboard@2026");
  const persons = genPersons(rng);
  const iterations = genIterations();
  const releases = genReleases(rng);
  const releasesBySystem = new Map<string, Release[]>();
  for (const r of releases) {
    const l = releasesBySystem.get(r.systemId) ?? [];
    l.push(r);
    releasesBySystem.set(r.systemId, l);
  }
  for (const l of releasesBySystem.values()) l.sort((a, b) => (a.releaseDate < b.releaseDate ? -1 : 1));

  const devsBySystem = new Map<string, Person[]>();
  for (const p of persons) {
    if (p.role !== "开发" || !p.active) continue;
    for (const s of p.systemIds) {
      const l = devsBySystem.get(s) ?? [];
      l.push(p);
      devsBySystem.set(s, l);
    }
  }

  const { mains, reqs } = genRequirements(rng, { releasesBySystem, iterations, devsBySystem });
  const commitDaily = genCommits(rng, persons, reqs);
  const mrs = genMrs(rng, reqs, persons);
  const aiUsage = genAiUsage(persons);
  const pipelines = genPipelines();
  const pipelineRuns = genPipelineRuns(rng, pipelines, persons);
  const qualitySnapshots = genQualitySnapshots(rng);
  const defects = genDefects(rng, reqs, releases, persons);
  const { cases, runs } = genTestData(rng);
  const tickets = genTickets(rng, persons);
  const alertHealth = genAlertHealth(rng);

  return {
    offices: OFFICES,
    systems: SYSTEMS,
    persons,
    mainReqs: mains,
    requirements: reqs,
    iterations,
    releases,
    pipelines,
    commitDaily,
    mrs,
    aiUsage,
    pipelineRuns,
    qualitySnapshots,
    defects,
    testCases: cases,
    testRuns: runs,
    tickets,
    alertHealth,
  };
}

export { splitTotal };
