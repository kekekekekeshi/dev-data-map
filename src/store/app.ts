/** 全局状态：筛选、身份模拟器、下钻抽屉 */
import { create } from "zustand";
import type { ReactNode } from "react";
import type { GlobalFilter, PersonaKey } from "../types";
import { PERSONAS } from "../mock/catalog";
import { rangePresets } from "../utils/date";

export interface DrillColumn {
  key: string;
  title: string;
  width?: number;
  align?: "left" | "right" | "center";
  render?: (value: unknown, row: Record<string, unknown>) => ReactNode;
}

export interface DrillState {
  title: string;
  subtitle?: string;
  columns: DrillColumn[];
  rows: Record<string, unknown>[];
}

interface AppState {
  filter: GlobalFilter;
  setFilter: (patch: Partial<GlobalFilter>) => void;
  personaKey: PersonaKey;
  setPersona: (key: PersonaKey) => void;
  drill: DrillState | null;
  openDrill: (d: DrillState) => void;
  closeDrill: () => void;
}

const presets = rangePresets();
const presetOf = (key: string) => presets.find((p) => p.key === key)!;

/** persona 切换时的默认筛选 */
export function defaultFilterOf(key: PersonaKey): GlobalFilter {
  const persona = PERSONAS.find((p) => p.key === key)!;
  if (key === "exec") {
    const p = presetOf("12m");
    return { start: p.start, end: p.end, granularity: "month" };
  }
  if (key === "office") {
    const p = presetOf("90d");
    return { start: p.start, end: p.end, granularity: "week", officeId: persona.officeId };
  }
  if (key === "ic") {
    const p = presetOf("90d");
    return { start: p.start, end: p.end, granularity: "week", officeId: persona.officeId };
  }
  const p = presetOf("90d");
  return { start: p.start, end: p.end, granularity: "week" };
}

export const useAppStore = create<AppState>((set) => ({
  filter: defaultFilterOf("exec"),
  setFilter: (patch) =>
    set((s) => {
      const next = { ...s.filter, ...patch };
      // 切处室时清掉不属于该处室的系统
      if (patch.officeId !== undefined) next.systemId = undefined;
      return { filter: next };
    }),
  personaKey: "exec",
  setPersona: (key) => set({ personaKey: key, filter: defaultFilterOf(key) }),
  drill: null,
  openDrill: (d) => set({ drill: d }),
  closeDrill: () => set({ drill: null }),
}));

export function personaOf(key: PersonaKey) {
  return PERSONAS.find((p) => p.key === key)!;
}
