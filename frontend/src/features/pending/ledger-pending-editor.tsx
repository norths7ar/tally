import { Button, TextArea } from "@radix-ui/themes";
import type { FormEvent } from "react";
import { type Transaction, type TransactionUpdate } from "@/api/client";

import { Input } from "@/components/ui/input";
import { Feedback, Field, selectClass, textareaClass } from "@/components/form-fields";
import { pendingCategory, type PendingDraft } from "./ledger-draft";
export function PendingEditor({
  form,
  setForm,
  transaction,
  categories,
  saving,
  error,
  onSave,
}: {
  form: PendingDraft;
  setForm: (value: PendingDraft) => void;
  transaction: Transaction;
  categories: Record<string, string[]>;
  saving: boolean;
  error: Error | null;
  onSave: (changes: TransactionUpdate) => void;
}) {
  const subcategories =
    form.category === pendingCategory
      ? []
      : [...new Set([...(categories[form.category] ?? []), form.subcategory].filter(Boolean))];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const unresolved = form.category === pendingCategory;
    onSave({
      description: form.description.trim(),
      amount: form.amount,
      date: form.date,
      category: form.category,
      subcategory: unresolved ? pendingCategory : form.subcategory || null,
      notes: form.notes.trim() || null,
      reviewed: !unresolved,
    });
  };

  return (
    <form className="pending-editor" onSubmit={submit}>
      <div className="pending-editor-heading">
        <h2 className="section-title">确认分类</h2>
        <p className="muted-text">#{transaction.id}</p>
      </div>
      <Field label="描述">
        <Input
          value={form.description}
          required
          onChange={(event) => setForm({ ...form, description: event.target.value })}
        />
      </Field>
      <div className="paired-fields">
        <Field label="金额">
          <Input
            type="number"
            min="0.01"
            step="0.01"
            value={form.amount}
            onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })}
          />
        </Field>
        <Field label="日期">
          <Input
            type="date"
            value={form.date}
            onChange={(event) => setForm({ ...form, date: event.target.value })}
          />
        </Field>
      </div>
      <Field label="主类别">
        <select
          className={selectClass}
          value={form.category}
          onChange={(event) => setForm({ ...form, category: event.target.value, subcategory: "" })}
        >
          {[...new Set([...Object.keys(categories), pendingCategory, form.category])].map(
            (category) => (
              <option key={category}>{category}</option>
            ),
          )}
        </select>
      </Field>
      {form.category === pendingCategory ? (
        <p className="help-text">保留后会继续出现在此列表。</p>
      ) : subcategories.length > 0 ? (
        <Field label="子类别">
          <select
            className={selectClass}
            value={form.subcategory}
            onChange={(event) => setForm({ ...form, subcategory: event.target.value })}
          >
            <option value="">请选择</option>
            {subcategories.map((subcategory) => (
              <option key={subcategory}>{subcategory}</option>
            ))}
          </select>
        </Field>
      ) : null}
      <Field label="备注">
        <TextArea
          className={textareaClass}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
        />
      </Field>
      <Button
        type="submit"
        disabled={
          saving ||
          !form.description.trim() ||
          form.amount <= 0 ||
          (subcategories.length > 0 && !form.subcategory)
        }
      >
        {saving ? "保存中…" : "保存分类"}
      </Button>
      <Feedback error={error} />
    </form>
  );
}
