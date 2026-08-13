/**
 * 日期工具：全部基于固定"数据截至日"（ANCHOR），保证固定种子下数字可复现。
 * 日期串一律为 YYYY-MM-DD。
 */
import type { Granularity } from "../types";

/** 数据截至日（模拟"今天"） */
export const ANCHOR = "2026-08-13";
/** 数据起始日（近 13 个月） */
export const DATA_START = "2025-08-01";

const DAY_MS = 86400000;

export function toDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}

export function fromDate(d: Date): string {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(s: string, n: number): string {
  return fromDate(new Date(toDate(s).getTime() + n * DAY_MS));
}

/** b - a 的天数 */
export function diffDays(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY_MS);
}

export function monthOf(s: string): string {
  return s.slice(0, 7);
}

/** 周一作为一周起点 */
export function weekStartOf(s: string): string {
  const d = toDate(s);
  const dow = (d.getDay() + 6) % 7;
  return fromDate(new Date(d.getTime() - dow * DAY_MS));
}

/** 简化节假日：周末 + 国庆周 + 春节周 + 元旦/五一/端午/中秋单日 */
const HOLIDAYS = new Set([
  "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-06", "2025-10-07",
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-02-19", "2026-02-20",
  "2026-04-06", "2026-05-01", "2026-06-19",
]);

export function isWorkday(s: string): boolean {
  const dow = toDate(s).getDay();
  if (dow === 0 || dow === 6) return false;
  return !HOLIDAYS.has(s);
}

/** [start, end] 闭区间的全部日期 */
export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function inRange(s: string, start: string, end: string): boolean {
  return s >= start && s <= end;
}

export function clampDate(s: string, min: string, max: string): string {
  return s < min ? min : s > max ? max : s;
}

/** 按粒度归桶：日→原值；周→周一；月→YYYY-MM */
export function bucketKey(s: string, g: Granularity): string {
  if (g === "day") return s;
  if (g === "week") return weekStartOf(s);
  return monthOf(s);
}

/** [start, end] 按粒度产出有序桶标签 */
export function bucketLabels(start: string, end: string, g: Granularity): string[] {
  const out: string[] = [];
  if (g === "month") {
    let m = monthOf(start);
    const last = monthOf(end);
    while (m <= last) {
      out.push(m);
      const [y, mm] = m.split("-").map(Number);
      m = mm === 12 ? `${y + 1}-01` : `${y}-${`${mm + 1}`.padStart(2, "0")}`;
    }
    return out;
  }
  const step = g === "week" ? 7 : 1;
  let d = g === "week" ? weekStartOf(start) : start;
  while (d <= end) {
    out.push(d);
    d = addDays(d, step);
  }
  return out;
}

/** 数据集中全部月份标签（13 个） */
export function allMonths(): string[] {
  return bucketLabels(DATA_START, ANCHOR, "month");
}

/* ---------- 时间预设 ---------- */

export interface RangePreset {
  key: string;
  label: string;
  start: string;
  end: string;
  granularity: Granularity;
}

export function rangePresets(): RangePreset[] {
  const end = ANCHOR;
  const thisMonthStart = `${monthOf(ANCHOR)}-01`;
  const q = Math.floor((toDate(ANCHOR).getMonth()) / 3) * 3 + 1;
  const quarterStart = `${ANCHOR.slice(0, 4)}-${`${q}`.padStart(2, "0")}-01`;
  return [
    { key: "7d", label: "近 7 天", start: addDays(end, -6), end, granularity: "day" },
    { key: "30d", label: "近 30 天", start: addDays(end, -29), end, granularity: "day" },
    { key: "90d", label: "近 90 天", start: addDays(end, -89), end, granularity: "week" },
    { key: "month", label: "本月", start: thisMonthStart, end, granularity: "day" },
    { key: "quarter", label: "本季", start: quarterStart, end, granularity: "week" },
    { key: "12m", label: "近 12 个月", start: addDays(end, -364), end, granularity: "month" },
    { key: "all", label: "全部（13 个月）", start: DATA_START, end, granularity: "month" },
  ];
}

/** 与当前筛选等长的上一周期 */
export function prevRange(start: string, end: string): { start: string; end: string } {
  const len = diffDays(start, end) + 1;
  return { start: addDays(start, -len), end: addDays(start, -1) };
}
