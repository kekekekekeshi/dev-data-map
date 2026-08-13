/**
 * 按日 Commit 明细派生器。
 * 生成器（聚合）与下钻抽屉（明细）调用同一个确定性函数，
 * 从根本上保证"聚合值 = 明细之和"。
 */
import type { CommitDailyFact, Person, PersonRole, SystemInfo } from "../types";
import { LARGE_COMMIT_LINES, FIXED_PERSONS } from "./catalog";
import { createRng, logNormal, randInt, chance } from "./rng";

export interface CommitDetail {
  hash: string;
  /** YYYY-MM-DD HH:mm */
  time: string;
  personId: string;
  systemId: string;
  reqId?: string;
  addBiz: number;
  delBiz: number;
  addTest: number;
  delTest: number;
  addCfg: number;
  delCfg: number;
  /** 净变更行数（新增-删除，业务+测试+配置） */
  net: number;
  isLarge: boolean;
  branch: string;
}

export interface DayCommitParams {
  date: string;
  personId: string;
  systemId: string;
  role: PersonRole;
  /** 有效 commit 数（来自聚合行） */
  count: number;
  /** 大提交概率 */
  pLarge: number;
  /** 行数规模系数 */
  sizeFactor: number;
  reqId?: string;
}

/** 人员×日的行为参数（生成器与派生器共用） */
export function commitBehaviorOf(person: Person, system: SystemInfo): { pLarge: number; sizeFactor: number } {
  const pLarge = person.personId === FIXED_PERSONS.bigCommitter.personId ? 0.42 : person.role === "开发" ? 0.06 : 0.02;
  const sizeFactor = system.complexityFactor * (person.role === "开发" ? 1 : 0.45);
  return { pLarge, sizeFactor };
}

export function genDayCommits(p: DayCommitParams): CommitDetail[] {
  const rng = createRng(`commit:${p.personId}:${p.systemId}:${p.date}`);
  const out: CommitDetail[] = [];
  for (let i = 0; i < p.count; i++) {
    const isLarge = chance(rng, p.pLarge);
    // 常规提交净变更中位数 ~90 行；大提交 600~2500 行
    const scale = isLarge ? logNormal(rng, Math.log(900), 0.45) : logNormal(rng, Math.log(90), 0.7);
    const gross = Math.max(6, Math.round(scale * p.sizeFactor));
    // 角色决定业务/测试/配置构成
    const bizShare = p.role === "开发" ? 0.72 : p.role === "测试" ? 0.15 : 0.1;
    const testShare = p.role === "开发" ? 0.18 : p.role === "测试" ? 0.75 : 0.1;
    const addBiz = Math.round(gross * bizShare);
    const addTest = Math.round(gross * testShare);
    const addCfg = Math.max(0, gross - addBiz - addTest);
    const delRatio = 0.25 + rng() * 0.3;
    const delBiz = Math.round(addBiz * delRatio * 0.9);
    const delTest = Math.round(addTest * delRatio * 0.7);
    const delCfg = Math.round(addCfg * delRatio * 0.5);
    const net = addBiz + addTest + addCfg - delBiz - delTest - delCfg;
    const hour = randInt(rng, 9, 20);
    const minute = randInt(rng, 0, 59);
    const hash = Array.from({ length: 8 }, () => "0123456789abcdef"[randInt(rng, 0, 15)]).join("");
    out.push({
      hash,
      time: `${p.date} ${`${hour}`.padStart(2, "0")}:${`${minute}`.padStart(2, "0")}`,
      personId: p.personId,
      systemId: p.systemId,
      reqId: p.reqId,
      addBiz,
      delBiz,
      addTest,
      delTest,
      addCfg,
      delCfg,
      net,
      isLarge: net > LARGE_COMMIT_LINES,
      branch: p.reqId ? `feature/${p.reqId}` : "feature/tech-opt",
    });
  }
  return out;
}

/** 由明细汇总出聚合行（生成器使用） */
export function aggregateDay(
  details: CommitDetail[],
  base: Pick<CommitDailyFact, "date" | "personId" | "officeId" | "systemId" | "reqId" | "revertCommits">,
): CommitDailyFact {
  const row: CommitDailyFact = {
    ...base,
    commits: details.length,
    addBiz: 0,
    delBiz: 0,
    addTest: 0,
    delTest: 0,
    addCfg: 0,
    delCfg: 0,
    largeCommits: 0,
  };
  for (const d of details) {
    row.addBiz += d.addBiz;
    row.delBiz += d.delBiz;
    row.addTest += d.addTest;
    row.delTest += d.delTest;
    row.addCfg += d.addCfg;
    row.delCfg += d.delCfg;
    if (d.isLarge) row.largeCommits += 1;
  }
  return row;
}
