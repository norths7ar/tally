import { Field, selectClass } from "@/components/form-fields";
import { Button } from "@radix-ui/themes";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, type RefundCreate, type SubscriptionCreate, type Transaction } from "@/api/client";

import { Input } from "@/components/ui/input";
import { CoverageFields } from "./coverage-fields";
import { confirmOtherEdits, formatDate, formatMoney } from "./utils";

type ActionProps = {
  transaction: Transaction;
  onSaved: () => void;
  report: (state: { dirty: boolean; busy: boolean }) => void;
  otherDirty: boolean;
};
function useActionStatus(report: ActionProps["report"], dirty: boolean, busy: boolean) {
  useEffect(() => report({ dirty, busy }), [report, dirty, busy]);
}
export function RefundForm({
  transaction,
  transactions,
  onSaved,
  report,
  otherDirty,
}: ActionProps & { transactions: Transaction[] }) {
  const refunded = transactions
    .filter((item) => item.refund_for_id === transaction.id)
    .reduce((sum, item) => sum + item.amount, 0);
  const remaining = Math.max(0, transaction.amount - refunded);
  const [initial] = useState<RefundCreate>(() => ({
    description: `${transaction.description} 退款`,
    amount: remaining,
    date: formatDate(new Date()),
  }));
  const [entry, setEntry] = useState(initial);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const create = useMutation({
    mutationFn: () => api.createRefund(transaction.id, entry, idempotencyKey),
    onSuccess: onSaved,
  });
  useActionStatus(
    report,
    entry.description !== initial.description ||
      entry.date !== initial.date ||
      entry.amount !== initial.amount,
    create.isPending,
  );
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirmOtherEdits(otherDirty)) create.mutate();
      }}
    >
      <p className="muted-text">
        已关联退款 {formatMoney(refunded)}，剩余可退 {formatMoney(remaining)}。
      </p>
      <Field label="退款描述">
        <Input
          value={entry.description}
          onChange={(event) => setEntry({ ...entry, description: event.target.value })}
        />
      </Field>
      <div className="paired-fields">
        <Field label="退款金额">
          <Input
            type="number"
            min="0.01"
            max={remaining}
            step="0.01"
            value={entry.amount}
            onChange={(event) => setEntry({ ...entry, amount: Number(event.target.value) })}
          />
        </Field>
        <Field label="退款日期">
          <Input
            type="date"
            allowPartial
            value={entry.date}
            onChange={(event) => setEntry({ ...entry, date: event.target.value })}
          />
        </Field>
      </div>
      {create.isError && <p className="error-text">{create.error.message}</p>}
      <div className="transaction-action-footer">
        <Button
          type="submit"
          disabled={
            create.isPending ||
            entry.amount <= 0 ||
            entry.amount > remaining ||
            !entry.description.trim()
          }
        >
          {create.isPending ? "保存中…" : "保存退款"}
        </Button>
      </div>
    </form>
  );
}

export function RecurringForm({ transaction, onSaved, report, otherDirty }: ActionProps) {
  const [name, setName] = useState(transaction.description);
  const [initialDate] = useState(() => formatDate(new Date()));
  const [nextDate, setNextDate] = useState(initialDate);
  const [mode, setMode] = useState<"same_day" | "fixed_days">("same_day");
  const [interval, setInterval] = useState("1");
  const [coverage, setCoverage] = useState({ start: "", end: "" });
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const create = useMutation({
    mutationFn: () => {
      const entry: SubscriptionCreate = {
        name: name.trim(),
        next_renewal_date: nextDate,
        renewal_mode: mode,
        renewal_interval: Number(interval),
        renewal_anchor_day: mode === "same_day" ? Number(nextDate.slice(8, 10)) : null,
        coverage_start: coverage.start || null,
        coverage_end: coverage.end || null,
      };
      return api.createSubscription(transaction.id, entry, idempotencyKey);
    },
    onSuccess: onSaved,
  });
  useActionStatus(
    report,
    name !== transaction.description ||
      nextDate !== initialDate ||
      mode !== "same_day" ||
      interval !== "1" ||
      Boolean(coverage.start || coverage.end),
    create.isPending,
  );
  if (transaction.subscription_id != null)
    return <p className="editor-note">这笔支出已经关联周期性付款。</p>;
  return (
    <form
      className="form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (confirmOtherEdits(otherDirty)) create.mutate();
      }}
    >
      <Field label="描述">
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="下次付款日">
        <Input
          type="date"
          allowPartial
          required
          value={nextDate}
          onChange={(event) => setNextDate(event.target.value)}
        />
      </Field>
      <div className="paired-fields">
        <Field label="续费方式">
          <select
            className={selectClass}
            value={mode}
            onChange={(event) => {
              const value = event.target.value as "same_day" | "fixed_days";
              setMode(value);
              setInterval(value === "same_day" ? "1" : "30");
            }}
          >
            <option value="same_day">按月同日</option>
            <option value="fixed_days">固定天数</option>
          </select>
        </Field>
        <Field label={mode === "same_day" ? "间隔月数" : "间隔天数"}>
          <Input
            type="number"
            min="1"
            max={mode === "same_day" ? "120" : "730"}
            value={interval}
            onChange={(event) => setInterval(event.target.value)}
          />
        </Field>
      </div>
      <CoverageFields
        start={coverage.start}
        end={coverage.end}
        paymentDate={nextDate}
        onChange={(start, end) => setCoverage({ start, end })}
      />
      {create.isError && <p className="error-text">{create.error.message}</p>}
      <div className="transaction-action-footer">
        <Button type="submit" disabled={create.isPending || !name.trim() || Number(interval) < 1}>
          {create.isPending ? "创建中…" : "创建周期性付款"}
        </Button>
      </div>
    </form>
  );
}
