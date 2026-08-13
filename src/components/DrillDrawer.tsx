/** 明细抽屉：下钻链路的终点，可排序、可导出 CSV */
import { useMemo } from "react";
import { Button, Drawer, Table, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useAppStore } from "../store/app";

const MAX_ROWS = 500;

function toCsv(columns: { key: string; title: string }[], rows: Record<string, unknown>[]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.title)).join(",");
  const body = rows.map((r) => columns.map((c) => esc(r[c.key])).join(",")).join("\n");
  return `\uFEFF${head}\n${body}`;
}

export function DrillDrawer() {
  const drill = useAppStore((s) => s.drill);
  const closeDrill = useAppStore((s) => s.closeDrill);

  const rows = useMemo(() => (drill ? drill.rows.slice(0, MAX_ROWS) : []), [drill]);

  const columns: ColumnsType<Record<string, unknown>> = useMemo(() => {
    if (!drill) return [];
    return drill.columns.map((c) => {
      const numeric = rows.length > 0 && rows.every((r) => r[c.key] === null || r[c.key] === undefined || typeof r[c.key] === "number");
      return {
        title: c.title,
        dataIndex: c.key,
        key: c.key,
        width: c.width,
        align: c.align ?? (numeric ? "right" : "left"),
        ellipsis: true,
        sorter: numeric
          ? (a: Record<string, unknown>, b: Record<string, unknown>) => ((a[c.key] as number) ?? -Infinity) - ((b[c.key] as number) ?? -Infinity)
          : undefined,
        render: c.render ? (v: unknown, row: Record<string, unknown>) => c.render!(v, row) : (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v)),
      };
    });
  }, [drill, rows]);

  const exportCsv = () => {
    if (!drill) return;
    const blob = new Blob([toCsv(drill.columns, rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${drill.title}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Drawer
      open={!!drill}
      onClose={closeDrill}
      width={980}
      title={
        <div>
          {drill?.title}
          {drill?.subtitle && (
            <Typography.Text type="secondary" style={{ marginLeft: 12, fontSize: 12, fontWeight: 400 }}>
              {drill.subtitle}
            </Typography.Text>
          )}
        </div>
      }
      extra={
        <Button size="small" onClick={exportCsv}>
          导出 CSV
        </Button>
      }
    >
      {drill && (
        <>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
            共 {drill.rows.length} 条{drill.rows.length > MAX_ROWS ? `，展示前 ${MAX_ROWS} 条` : ""}
          </Typography.Paragraph>
          <Table
            size="small"
            rowKey={(_, i) => String(i)}
            columns={columns}
            dataSource={rows}
            pagination={{ pageSize: 50, showSizeChanger: false, size: "small" }}
            scroll={{ x: "max-content" }}
          />
        </>
      )}
    </Drawer>
  );
}
