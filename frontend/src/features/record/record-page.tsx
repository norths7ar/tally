import { keys } from "@/api/query-keys";
import "@/features/record/record-page.css";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, Wallet } from "lucide-react";
import { PlansPanel } from "@/features/ledger/plans/plans-panel";
import { api } from "@/api/client";
import { BatchEntry } from "@/features/record/batch-entry";

export function RecordPage() {
  return (
    <section className="page-stack record-page">
      <header className="record-heading">
        <h1 className="page-title">随手记</h1>
        <HomeSummary />
      </header>
      <div
        id="record-batch"
        onKeyDown={(event) => {
          if (
            event.defaultPrevented ||
            !event.ctrlKey ||
            event.key !== "Enter" ||
            event.repeat ||
            event.nativeEvent.isComposing
          )
            return;
          event.preventDefault();
          event.currentTarget
            .querySelector<HTMLButtonElement>(
              '#record-batch button[data-primary-action="true"]:not(:disabled)',
            )
            ?.click();
        }}
      >
        <BatchEntry />
      </div>
      <section className="home-plans" aria-label="付款计划">
        <PlansPanel />
      </section>
    </section>
  );
}

function HomeSummary() {
  const summary = useQuery({
    queryKey: keys.summary,
    queryFn: api.homeSummary,
    refetchInterval: 5000,
  });
  const data = summary.data;
  return (
    <div className="home-statistics" aria-label="今日统计">
      <div className="home-statistic-line">
        <Briefcase size={16} aria-hidden="true" />
        <span>
          今日投递 <strong>{data?.today_applications ?? "—"}</strong> 个
        </span>
        <span className="home-statistic-total">
          累计 <strong>{data?.total_applications ?? "—"}</strong> 个
        </span>
      </div>
      <div className="home-statistic-line">
        <Wallet size={16} aria-hidden="true" />
        <span>
          今日消费 <strong>{data ? money(data.today_expense) : "—"}</strong>
        </span>
        <span className="home-statistic-total">
          本月 <strong>{data ? money(data.month_expense) : "—"}</strong>
        </span>
      </div>
      {summary.isError && (
        <span className="feedback-error" role="alert">
          统计暂时无法读取
        </span>
      )}
    </div>
  );
}
function money(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
}
