import { keys } from "@/api/query-keys";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/api/client";
import { Feedback, selectClass } from "@/components/form-fields";
import { type Basis, type Granularity } from "./utils";
import { Segmented } from "./fields";
import { AnalysisContent } from "./analysis-content";
import "./analysis-page.css";

export function AnalysisPage() {
  const [granularity, setGranularity] = useState<Granularity>("month");
  const [basis, setBasis] = useState<Basis>("amortized");
  const [periods, setPeriods] = useState<Partial<Record<Granularity, string>>>({});
  const period = periods[granularity] ?? null;
  const analysis = useQuery({
    queryKey: [...keys.analysis, granularity, period, basis],
    queryFn: async () => ({
      report: await api.expenseAnalysis(granularity, period, basis),
      granularity,
      basis,
    }),
    placeholderData: keepPreviousData,
  });
  const report = analysis.data?.report;
  const options = granularity === "month" ? report?.months : report?.years;
  const selectedPeriod = analysis.isPlaceholderData
    ? (period ?? (analysis.data?.granularity === granularity ? report?.selected_period : null))
    : report?.selected_period;
  return (
    <section className="page-stack analysis-page">
      <header className="analysis-header">
        <h1 className="page-title">开销分析</h1>
        <div className="analysis-filters">
          <Segmented
            value={granularity}
            options={[
              { value: "month", label: "月" },
              { value: "year", label: "年" },
            ]}
            onChange={(value) => setGranularity(value as Granularity)}
          />
          <Segmented
            value={basis}
            options={[
              { value: "amortized", label: "摊销后" },
              { value: "cash", label: "现金流" },
            ]}
            onChange={(value) => setBasis(value as Basis)}
          />
          {options && (
            <select
              className={`${selectClass} analysis-period-select`}
              aria-label={granularity === "month" ? "月份" : "年份"}
              value={selectedPeriod ?? ""}
              onChange={(event) =>
                setPeriods((current) => ({
                  ...current,
                  [granularity]: event.target.value,
                }))
              }
            >
              {!selectedPeriod && (
                <option value="" disabled>
                  —
                </option>
              )}
              {options.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          )}
        </div>
      </header>
      {analysis.isPending ? (
        <p className="muted-text">正在分析…</p>
      ) : analysis.isError ? (
        <Feedback error={analysis.error} />
      ) : !report?.current || !report.selected_period ? (
        <div className="empty-panel">暂无账目数据。</div>
      ) : (
        <div aria-busy={analysis.isPlaceholderData} inert={analysis.isPlaceholderData}>
          <AnalysisContent
            data={report}
            basis={analysis.data.basis}
            granularity={analysis.data.granularity}
          />
        </div>
      )}
    </section>
  );
}
