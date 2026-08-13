/** 全局筛选：时间预设 + 粒度 + 部门-处室-系统级联，全站共享 */
import { useMemo } from "react";
import { Segmented, Select, Space, Tag } from "antd";
import { getMockData } from "../mock";
import { useAppStore } from "../store/app";
import { rangePresets } from "../utils/date";
import type { Granularity } from "../types";

const GRAN_OPTIONS = [
  { label: "日", value: "day" },
  { label: "周", value: "week" },
  { label: "月", value: "month" },
];

export function GlobalFilterBar() {
  const filter = useAppStore((s) => s.filter);
  const setFilter = useAppStore((s) => s.setFilter);
  const data = getMockData();
  const presets = useMemo(() => rangePresets(), []);

  const currentPreset = presets.find((p) => p.start === filter.start && p.end === filter.end)?.key;

  const systems = data.systems.filter((s) => !filter.officeId || s.officeId === filter.officeId);

  return (
    <div className="filter-bar">
      <Space size={8} wrap>
        <Select
          size="small"
          style={{ width: 140 }}
          value={currentPreset ?? "custom"}
          options={[...presets.map((p) => ({ label: p.label, value: p.key })), ...(currentPreset ? [] : [{ label: `${filter.start}~${filter.end}`, value: "custom", disabled: true }])]}
          onChange={(key) => {
            const p = presets.find((x) => x.key === key);
            if (p) setFilter({ start: p.start, end: p.end, granularity: p.granularity });
          }}
        />
        <Segmented
          size="small"
          value={filter.granularity}
          options={GRAN_OPTIONS}
          onChange={(v) => setFilter({ granularity: v as Granularity })}
        />
        <Select
          size="small"
          style={{ width: 130 }}
          placeholder="全部处室"
          allowClear
          value={filter.officeId}
          options={data.offices.map((o) => ({ label: o.officeName, value: o.officeId }))}
          onChange={(v) => setFilter({ officeId: v ?? undefined })}
        />
        <Select
          size="small"
          style={{ width: 150 }}
          placeholder="全部系统"
          allowClear
          showSearch
          optionFilterProp="label"
          value={filter.systemId}
          options={systems.map((s) => ({ label: s.systemName, value: s.systemId }))}
          onChange={(v) => setFilter({ systemId: v ?? undefined })}
        />
        <Tag color="blue" style={{ marginInlineEnd: 0 }}>
          数据截至 2026-08-13 · 模拟数据
        </Tag>
      </Space>
    </div>
  );
}
