import { Button, IconButton } from "@radix-ui/themes";
import { CalendarDays, Check, Ellipsis, Repeat, Wallet } from "lucide-react";
import { type ExpectedRecord } from "@/api/client";

import { formatMoney } from "../utils";
import { categoryLabel, type ExpectedAction } from "./utils";

const monthDay = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" });
const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" });

export function ExpectedTable({
  records,
  onAction,
}: {
  records: ExpectedRecord[];
  onAction: (action: ExpectedAction) => void;
}) {
  if (!records.length) return <div className="empty-panel plans-empty">暂无付款计划</div>;
  return (
    <ul className="plan-list" aria-label="付款计划">
      {records.map((record) => {
        const scheduled = record.next_date ? new Date(record.next_date + "T12:00:00") : null;
        const coverage =
          record.coverage_start && record.coverage_end
            ? `${record.coverage_start} 至 ${record.coverage_end}`
            : "";
        const dueToday = record.state === "今日待确认";
        const overdue = record.state === "已过期";
        return (
          <li className="plan-row" key={`${record.source}-${record.id}`}>
            <div className="plan-date" data-due={dueToday || overdue}>
              <strong>
                {scheduled ? (
                  <time dateTime={record.next_date ?? undefined} title={record.next_date ?? ""}>
                    {dueToday ? "今天" : monthDay.format(scheduled)}
                  </time>
                ) : (
                  "待定"
                )}
              </strong>
              <small>
                {overdue
                  ? "已逾期"
                  : scheduled
                    ? (dueToday ? monthDay : weekday).format(scheduled)
                    : "长期计划"}
              </small>
            </div>
            <div className="plan-description-cell">
              <span className="plan-symbol" aria-hidden>
                {record.source === "subscription" ? <Repeat size={18} /> : <Wallet size={18} />}
              </span>
              <div>
                <strong>{record.description}</strong>
                <small>{categoryLabel(record)}</small>
              </div>
            </div>
            <div className="plan-cycle">
              {record.cycle}
              {coverage && (
                <small title={`生效期：${coverage}`} aria-label={`生效期：${coverage}`}>
                  <CalendarDays size={13} aria-hidden /> {coverage}
                </small>
              )}
            </div>
            <span className="plan-amount">{formatMoney(record.amount)}</span>
            <div className="plan-actions">
              <Button
                type="button"
                size="1"
                variant="ghost"
                onClick={() => onAction({ mode: "confirm", record })}
              >
                <Check size={15} />
                入账
              </Button>
              <IconButton
                type="button"
                size="2"
                variant="ghost"
                aria-label={`编辑 ${record.description}`}
                onClick={() => onAction({ mode: "edit", record })}
              >
                <Ellipsis size={19} />
              </IconButton>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
