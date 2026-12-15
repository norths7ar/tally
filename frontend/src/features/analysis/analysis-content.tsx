import { useMemo, useState } from "react";
import { type ExpenseAnalysis } from "@/api/client";
import { EChart } from "@/components/echart";
import { cumulativeNetExpense, netExpense } from "@/features/analysis/calculations";
import {
  aggregateBreakdown,
  money,
  type Basis,
  type BreakdownLevel,
  type DetailSelection,
  type Granularity,
} from "./utils";
import { barOption, fillDaily, lineOption } from "./charts";
import { Segmented } from "./fields";
import { BudgetEditor, BudgetStatus } from "./budget-editor";
import { Breakdown, DetailDialog } from "./detail-dialog";

export function AnalysisContent({
  data,
  basis,
  granularity,
}: {
  data: ExpenseAnalysis;
  basis: Basis;
  granularity: Granularity;
}) {
  const current = data.current!;
  const cash = data.cash_current!;
  const [level, setLevel] = useState<BreakdownLevel>("category");
  const [detail, setDetail] = useState<DetailSelection | null>(null);
  const daily = useMemo(() => cumulativeNetExpense(fillDaily(data)), [data]);
  const basisLabel = basis === "cash" ? "现金流" : "摊销后";
  const elapsedDays = data.days ?? 0;
  const budgetLimit =
    granularity === "month"
      ? basis === "cash"
        ? data.budget?.cash_total
        : data.budget?.amortized_total
      : null;
  const monthly = granularity === "month";
  const dashed =
    monthly &&
    basis === "amortized" &&
    daily.slice(elapsedDays).some((row) => row.expense !== (daily[elapsedDays - 1]?.expense ?? 0));
  const chart = useMemo(
    () =>
      monthly
        ? lineOption(daily, elapsedDays, budgetLimit, dashed)
        : barOption(data.timeline ?? []),
    [daily, elapsedDays, budgetLimit, dashed, data.timeline, monthly],
  );
  const hasChartData = monthly ? daily.length > 0 : elapsedDays > 0;
  const net = netExpense(current);

  return (
    <div className="analysis-sections">
      <section className="analysis-trend" aria-label="支出走势">
        <div className="analysis-mast">
          <div className="analysis-total">
            <span className="analysis-total-label">
              {monthly && basis === "amortized" ? "全月摊销后净支出" : "本期净支出"}
            </span>
            <strong>{money(net)}</strong>
            <div className="analysis-totals-pair">
              <span>
                支出 <b>{money(current.expense)}</b>
              </span>
              <span>
                收入 <b>{money(current.income)}</b>
              </span>
            </div>
          </div>
          {monthly && (
            <div className="analysis-budget">
              <div className="analysis-budget-head">
                <span>月度预算</span>
                <BudgetEditor
                  month={data.selected_period!}
                  budget={data.budget ?? { amortized_total: null, cash_total: null }}
                />
              </div>
              <BudgetStatus label={basisLabel} actual={net} budget={budgetLimit} />
            </div>
          )}
        </div>
        <div className="chart-heading">
          <h2>{monthly ? "累计净支出" : "各月净支出"}</h2>
          <div className="analysis-key">
            <span>{monthly ? "已计入" : basisLabel}</span>
            {dashed && <span className="analysis-key-projection">后续已付摊销</span>}
          </div>
        </div>
        {hasChartData ? (
          <EChart option={chart} height={270} />
        ) : (
          <p className="empty-message">期间尚未开始，暂无已发生支出。</p>
        )}
      </section>
      <section className="analysis-cash" aria-label="实际现金收支">
        <h2>实际现金收支</h2>
        <dl>
          <div>
            <dt>现金支出</dt>
            <dd>{money(cash.expense)}</dd>
          </div>
          <div>
            <dt>现金收入</dt>
            <dd>{money(cash.income)}</dd>
          </div>
          <div>
            <dt>日均现金支出</dt>
            <dd>{elapsedDays ? money(cash.expense / elapsedDays) : "—"}</dd>
          </div>
          <div>
            <dt>收支结余</dt>
            <dd>{money(cash.balance)}</dd>
          </div>
        </dl>
      </section>
      <section className="form-stack">
        <div className="section-heading">
          <h2>分类明细</h2>
          <Segmented
            value={level}
            options={[
              { value: "category", label: "主类别" },
              { value: "subcategory", label: "子类别" },
            ]}
            onChange={(value) => setLevel(value as BreakdownLevel)}
          />
        </div>
        <div className="breakdown-grid">
          <Breakdown
            title={`支出 · ${basisLabel}`}
            showRing
            rows={aggregateBreakdown(current.expense_breakdown, level)}
            onSelect={(row) => setDetail({ row, bucket: "expense", level })}
          />
          <Breakdown
            title="收入"
            rows={aggregateBreakdown(current.income_breakdown, level)}
            onSelect={(row) => setDetail({ row, bucket: "income", level })}
          />
        </div>
      </section>
      <details className="analysis-methodology">
        <summary>统计口径</summary>
        <dl>
          <div>
            <dt>净支出与结余</dt>
            <dd>
              净支出 = 支出（已扣关联退款）− 收入；收支结余 = 收入 −
              付款口径支出（已扣关联退款）。日均现金支出按期间已过天数计算。
            </dd>
          </div>
          <div>
            <dt>现金流</dt>
            <dd>按实际付款日期统计支出，关联退款在退款日抵扣。</dd>
          </div>
          <div>
            <dt>摊销后</dt>
            <dd>
              设置生效期的支出按起止日（含）逐天分摊，月度视图的实线截至已过日期，虚线续计已付款的后续摊销。未设置生效期的支出按付款日归属。
            </dd>
          </div>
        </dl>
      </details>
      <DetailDialog data={current} selection={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
