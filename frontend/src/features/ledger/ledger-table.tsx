import { Button, IconButton, Checkbox } from "@radix-ui/themes";
import type { Table } from "@tanstack/react-table";
import {
  ArrowDownUp,
  ArrowDownLeft,
  ArrowLeftRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  House,
  ShoppingBag,
  TrainFront,
  Utensils,
} from "lucide-react";
import type { Transaction } from "@/api/client";

import { today } from "@/lib/date";
import { cn } from "@/lib/utils";
import { formatMoney, signedExpense } from "./utils";

const monthDay = new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" });
const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" });

function symbol(row: Transaction) {
  if (row.type === "收入") return { Icon: ArrowDownLeft, tone: "income" };
  if (row.type === "迁移") return { Icon: ArrowLeftRight, tone: "transfer" };
  if (row.category === "餐饮") return { Icon: Utensils, tone: "food" };
  if (row.category === "交通") return { Icon: TrainFront, tone: "travel" };
  if (row.category === "住房") return { Icon: House, tone: "home" };
  if (row.category === "购物") return { Icon: ShoppingBag, tone: "shop" };
  return { Icon: CircleDollarSign, tone: "other" };
}

export function LedgerTable({
  table,
  rowCount,
  pending,
  error,
  onEdit,
}: {
  table: Table<Transaction>;
  rowCount: number;
  pending: boolean;
  error: Error | null;
  onEdit: (row: Transaction) => void;
}) {
  if (pending)
    return (
      <p className="empty-panel" role="status">
        正在读取账目…
      </p>
    );
  if (error)
    return (
      <p className="empty-panel field-error" role="alert">
        {error.message}
      </p>
    );
  if (!rowCount) return <p className="empty-panel">没有符合条件的记录</p>;

  const groups = new Map<string, ReturnType<typeof table.getRowModel>["rows"]>();
  for (const row of table.getRowModel().rows) {
    const day = row.original.date;
    const group = groups.get(day);
    if (group) group.push(row);
    else groups.set(day, [row]);
  }
  const showPages = table.getPageCount() > 1;
  const sorting = table.getState().sorting;
  return (
    <div className="ledger-list">
      <div className="ledger-list-controls">
        <label>
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
          />
          选择当前页
        </label>
        <span>共 {rowCount} 笔</span>
        <Button
          type="button"
          variant="ghost"
          size="1"
          onClick={() =>
            table.setSorting([{ id: "date", desc: !sorting[0]?.desc }, ...sorting.slice(1)])
          }
        >
          <ArrowDownUp size={14} />
          {sorting[0]?.desc ? "最新在前" : "最早在前"}
        </Button>
      </div>
      {[...groups].map(([day, group]) => {
        const stamp = new Date(day + "T12:00:00");
        const net = group.reduce((cents, row) => cents + signedExpense(row.original), 0);
        return (
          <section className="ledger-day" key={day} aria-label={day}>
            <div className="ledger-day-head">
              <h2>
                <time dateTime={day}>
                  {day === today() ? "今天 · " : ""}
                  {monthDay.format(stamp)}
                </time>
                <small>{weekday.format(stamp)}</small>
              </h2>
              <span>
                {group.length} 笔 · 净支出 {formatMoney(net / 100)}
              </span>
            </div>
            <ul className="ledger-day-rows">
              {group.map((item) => {
                const row = item.original;
                const { Icon, tone } = symbol(row);
                return (
                  <li
                    className={cn("ledger-entry", item.getIsSelected() && "ledger-entry-selected")}
                    key={row.id}
                  >
                    <Checkbox
                      aria-label={`选择 ${row.description}`}
                      checked={item.getIsSelected()}
                      onCheckedChange={(checked) => item.toggleSelected(checked === true)}
                    />
                    <button
                      type="button"
                      className="ledger-entry-button"
                      onClick={() => onEdit(row)}
                    >
                      <span className="ledger-entry-symbol" data-tone={tone}>
                        <Icon size={19} aria-hidden />
                      </span>
                      <span className="ledger-entry-main">
                        <strong>{row.description}</strong>
                        {row.notes && (
                          <small className="ledger-entry-note" title={row.notes}>
                            {row.notes}
                          </small>
                        )}
                      </span>
                      <span className="ledger-entry-category">
                        {[
                          row.category || (row.type === "支出" ? "未分类" : row.type),
                          row.subcategory,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                        {row.coverage_start && row.coverage_end && (
                          <span
                            className="ledger-coverage-marker"
                            aria-label={`生效期 ${row.coverage_start} 至 ${row.coverage_end}`}
                            title={`生效期 ${row.coverage_start} 至 ${row.coverage_end}`}
                          >
                            <CalendarDays size={15} aria-hidden />
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "ledger-entry-amount",
                          row.type === "收入" && "ledger-income",
                        )}
                      >
                        {row.type === "收入" ? "+" : row.type === "支出" ? "−" : ""}
                        {formatMoney(row.amount)}
                      </span>
                      <ChevronRight className="ledger-entry-arrow" size={16} aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {showPages && (
        <div className="ledger-pagination">
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            aria-label="上一页"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft size={18} />
          </IconButton>
          <span>
            第 {table.getState().pagination.pageIndex + 1} / {table.getPageCount()} 页
          </span>
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            aria-label="下一页"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRight size={18} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
