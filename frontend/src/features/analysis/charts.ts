import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { type ExpenseAnalysis } from "@/api/client";
import { netExpense } from "@/features/analysis/calculations";
import { money } from "./utils";

echarts.use([
  BarChart,
  LineChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

export function lineOption(
  rows: { date: string; expense: number }[],
  elapsedDays: number,
  budgetLimit: number | null | undefined,
  showProjection: boolean,
) {
  const split = Math.max(0, Math.min(elapsedDays, rows.length));

  const markLine =
    budgetLimit != null
      ? {
          silent: true,
          symbol: "none",
          lineStyle: { color: "#c9893c", width: 1.5 },
          label: {
            formatter: () => `预算 ${money(budgetLimit)}`,
            position: "insideEndTop" as const,
            color: "#8b5319",
          },
          data: [{ yAxis: budgetLimit }],
        }
      : { data: [] };

  const series = [];
  if (split > 0) {
    series.push({
      id: "actual",
      name: "累计净支出",
      type: "line",
      showSymbol: split === 1,
      data: rows.map((row, index) => (index < split ? row.expense : null)),
      itemStyle: { color: "#2861cf" },
      lineStyle: { width: 3 },
      areaStyle: {
        color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
          { offset: 0, color: "#70a1f44a" },
          { offset: 1, color: "#d7e8ff12" },
        ]),
      },
      markLine,
    });
  }
  if (showProjection) {
    const startIndex = Math.max(0, split - 1);
    series.push({
      id: "projection",
      name: "后续已付摊销",
      type: "line",
      showSymbol: false,
      data: rows.map((row, index) => (index >= startIndex ? row.expense : null)),
      itemStyle: { color: "#628ed8" },
      lineStyle: { width: 2, type: "dashed" as const, color: "#628ed8" },
      markLine: series.length === 0 ? markLine : { data: [] },
    });
  }

  return {
    tooltip: {
      trigger: "axis",
      formatter: (params: unknown) => {
        const items = Array.isArray(params) ? params : [params];
        const valid = items.filter(
          (item): item is { axisValueLabel?: string; dataIndex?: number; value?: unknown } =>
            typeof item === "object" && item !== null && "value" in item && item.value != null,
        );
        const point = valid[0];
        if (!point) return "";
        const index = point.dataIndex ?? 0;
        const suffix = index >= split ? "（含后续已付摊销）" : "";
        return `${point.axisValueLabel ?? ""}${suffix}<br/>累计净支出：${money(Number(point.value))}`;
      },
    },
    grid: { left: 65, right: 24, top: 28, bottom: 35 },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: rows.map((row) => row.date.slice(5)),
    },
    yAxis: {
      type: "value",
      splitLine: { lineStyle: { color: "#e5edf7" } },
      ...(budgetLimit != null
        ? { max: (value: { max: number }) => Math.max(value.max, budgetLimit) }
        : {}),
    },
    series: series.length ? series : [{ type: "line", data: [], markLine }],
  };
}

export function barOption(rows: { label: string; expense: number; income: number }[]) {
  return {
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: unknown) => money(Number(value)),
    },
    grid: { left: 65, right: 24, top: 20, bottom: 35 },
    xAxis: { type: "category", data: rows.map((row) => row.label) },
    yAxis: { type: "value" },
    series: [
      {
        id: "net",
        name: "净支出",
        type: "bar",
        barMaxWidth: 40,
        data: rows.map(netExpense),
        itemStyle: {
          borderRadius: 5,
          color: "#3f74d4",
        },
      },
    ],
  };
}

export function fillDaily(data: ExpenseAnalysis) {
  const rows = data.current?.daily ?? [];
  const totalDays = data.total_days ?? data.days ?? 0;
  if (!data.selected_period || data.selected_period.length !== 7 || !totalDays) return [];
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return Array.from({ length: totalDays }, (_, i) => {
    const date = `${data.selected_period}-${String(i + 1).padStart(2, "0")}`;
    return byDate.get(date) ?? { date, income: 0, expense: 0 };
  });
}
