import { keys } from "@/api/query-keys";
import { Button, Checkbox, TextArea } from "@radix-ui/themes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, settingsApi, type ConfirmExpected, type ExpectedWrite } from "@/api/client";
import { invalidateFinance } from "@/api/invalidate";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Feedback, Field, selectClass, textareaClass } from "@/components/form-fields";
import { today } from "@/lib/date";
import { CoverageFields } from "../coverage-fields";
import { categoryValues, type ExpectedAction } from "./utils";
import { CategoryFields } from "./fields";

export function ExpectedForm({ action, onDone }: { action: ExpectedAction; onDone: () => void }) {
  const [discard, setDiscard] = useState(false);

  const queryClient = useQueryClient();
  const categories = useQuery({
    queryKey: keys.settings,
    queryFn: settingsApi.get,
    select: (settings) => settings.records.categories,
  });
  const record = action.mode === "create" ? null : action.record;
  const confirming = action.mode === "confirm";
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [initial] = useState(() => ({
    description: record?.description ?? "",
    amount: record?.amount.toString() ?? "",
    repeat: record?.source === "subscription" ? (record.renewal_mode ?? "same_day") : "once",
    hasDate: action.mode === "create" || record?.next_date != null,
    dueDate: confirming ? today() : (record?.next_date ?? today()),
    category: record?.category ?? "",
    subcategory: record?.subcategory ?? "",
    notes: record?.notes ?? "",
    renewalInterval: record?.renewal_interval?.toString() ?? "1",
    start: record?.coverage_start ?? "",
    end: record?.coverage_end ?? "",
  }));
  const [form, setForm] = useState(initial);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const recurring = form.repeat !== "once";

  const mutation = useMutation({
    mutationFn: async () => {
      const [category, subcategory] = categoryValues(
        categories.data?.支出 ?? {},
        form.category,
        form.subcategory,
        action.mode !== "create",
      );
      const fields = {
        description: form.description.trim(),
        amount: Number(form.amount),
        category,
        subcategory,
        notes: form.notes.trim() || null,
      };
      const coverage = { coverage_start: form.start || null, coverage_end: form.end || null };
      if (action.mode === "confirm") {
        const payload: ConfirmExpected = { ...fields, ...coverage, payment_date: form.dueDate };
        return api.confirmExpected(action.record, payload, idempotencyKey);
      }
      const keepLegacyCoverage =
        record?.coverage_unit === "months" &&
        form.dueDate === initial.dueDate &&
        form.start === initial.start &&
        form.end === initial.end;
      const payload: ExpectedWrite = {
        ...fields,
        recurring,
        due_date: recurring || form.hasDate ? form.dueDate : null,
        renewal_mode: form.repeat === "fixed_days" ? "fixed_days" : "same_day",
        renewal_interval: recurring ? Number(form.renewalInterval) : 1,
        ...(keepLegacyCoverage
          ? { coverage_unit: record.coverage_unit, coverage_interval: record.coverage_interval }
          : coverage),
      };
      return action.mode === "create"
        ? api.createExpected(payload, idempotencyKey)
        : api.updateExpected(action.record, payload);
    },
    onSuccess: async () => {
      await invalidateFinance(queryClient);
      onDone();
    },
  });
  const deletion = useMutation({
    mutationFn: () => {
      if (!record) throw new Error("找不到付款计划");
      return api.deleteExpected(record);
    },
    onSuccess: async () => {
      await invalidateFinance(queryClient);
      onDone();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate();
  };
  const busy = mutation.isPending || deletion.isPending;

  function dismiss() {
    if (busy) return;
    if (dirty) setDiscard(true);
    else onDone();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
    >
      <DialogContent layout="center" className="plan-dialog" dirty={dirty} busy={busy}>
        <form className="form-stack plan-form" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>
              {confirming ? "确认入账" : action.mode === "create" ? "新增付款计划" : "编辑付款计划"}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {confirming ? "填写实际付款信息后入账。" : "设置付款安排与成本的生效期。"}
            </DialogDescription>
          </DialogHeader>
          <div className="paired-fields plan-description">
            <Field label="描述">
              <Input
                value={form.description}
                required
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </Field>
            <Field label="金额（元）">
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                required
                onChange={(event) => setForm({ ...form, amount: event.target.value })}
              />
            </Field>
          </div>
          {!confirming && !recurring && (
            <label className="plan-checkbox">
              <Checkbox
                checked={form.hasDate}
                onCheckedChange={(checked) => setForm({ ...form, hasDate: checked === true })}
              />
              设置计划付款日
            </label>
          )}
          {(confirming || recurring || form.hasDate) && (
            <Field label={confirming ? "实际付款日" : "计划付款日"}>
              <Input
                type="date"
                allowPartial
                value={form.dueDate}
                required
                max={confirming ? today() : undefined}
                onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              />
            </Field>
          )}
          {confirming && record?.next_date && (
            <p className="plan-scheduled">原计划 {record.next_date}</p>
          )}
          {!confirming && (
            <div className="paired-fields">
              <Field label="重复">
                <select
                  className={selectClass}
                  value={form.repeat}
                  disabled={action.mode === "edit" && !recurring}
                  onChange={(event) => {
                    const repeat = event.target.value;
                    if (repeat === "once" || repeat === "fixed_days" || repeat === "same_day")
                      setForm({
                        ...form,
                        repeat,
                        renewalInterval: repeat === "fixed_days" ? "30" : "1",
                      });
                  }}
                >
                  {!recurring || action.mode === "create" ? (
                    <option value="once">一次性</option>
                  ) : null}
                  <option value="same_day" disabled={action.mode === "edit" && !recurring}>
                    按月重复
                  </option>
                  <option value="fixed_days" disabled={action.mode === "edit" && !recurring}>
                    按天重复
                  </option>
                </select>
              </Field>
              {recurring && (
                <Field label={form.repeat === "same_day" ? "间隔月数" : "间隔天数"}>
                  <Input
                    type="number"
                    min="1"
                    required
                    max={form.repeat === "same_day" ? "120" : "730"}
                    value={form.renewalInterval}
                    onChange={(event) => setForm({ ...form, renewalInterval: event.target.value })}
                  />
                </Field>
              )}
            </div>
          )}
          <CoverageFields
            start={form.start}
            end={form.end}
            paymentDate={form.dueDate}
            onChange={(start, end) => setForm({ ...form, start, end })}
          />
          <CategoryFields
            categories={categories.data?.支出 ?? {}}
            preserveCurrent={action.mode !== "create"}
            category={form.category}
            subcategory={form.subcategory}
            onChange={(category, subcategory) => setForm({ ...form, category, subcategory })}
          />
          <Field label="备注">
            <TextArea
              className={textareaClass}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </Field>
          <Feedback error={mutation.error ?? deletion.error} />
          <div className="plan-footer">
            {action.mode === "edit" && (
              <Button
                type="button"
                variant="ghost"
                className="plan-delete"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("删除付款计划？历史流水会保留。")) deletion.mutate();
                }}
              >
                删除计划
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={dismiss} disabled={busy}>
              取消
            </Button>
            <Button
              type="submit"
              disabled={busy || !form.description.trim() || Number(form.amount) <= 0}
            >
              {mutation.isPending ? "提交中…" : confirming ? "确认入账" : "保存"}
            </Button>
          </div>
          {discard && (
            <div className="plan-discard" role="alert">
              <strong>放弃未保存的修改？</strong>
              <Button
                type="button"
                size="1"
                variant="ghost"
                onClick={() => setDiscard(false)}
                autoFocus
              >
                继续编辑
              </Button>
              <Button type="button" size="1" color="red" onClick={onDone}>
                放弃修改
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
