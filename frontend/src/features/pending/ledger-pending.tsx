import { keys } from "@/api/query-keys";
import { Button } from "@radix-ui/themes";

import "@/features/pending/pending-page.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, settingsApi, type Transaction, type TransactionUpdate } from "@/api/client";
import { invalidateFinance } from "@/api/invalidate";

import { Feedback, Field, selectClass } from "@/components/form-fields";
import { PendingTable } from "./ledger-pending-table";
import { PendingEditor } from "./ledger-pending-editor";
import { createPendingDraft, type PendingDraft } from "./ledger-draft";
import { canDiscard } from "@/components/editor-dismiss";
import { UnsavedChanges } from "@/components/unsaved-changes";

export function LedgerPending() {
  const queryClient = useQueryClient();
  const pending = useQuery({
    queryKey: keys.pendingTransactions,
    queryFn: api.pendingTransactions,
  });
  const categories = useQuery({
    queryKey: keys.settings,
    queryFn: settingsApi.get,
    select: (settings) => settings.records.categories,
  });
  const [editing, setEditing] = useState<{
    id: number;
    initial: PendingDraft;
    form: PendingDraft;
  } | null>(null);
  const selected = pending.data?.find((row) => row.id === editing?.id);
  const dirty =
    !!selected &&
    editing !== null &&
    JSON.stringify(editing.form) !== JSON.stringify(editing.initial);
  function selectRow(row: Transaction) {
    if (busy || row.id === editing?.id || !canDiscard(dirty)) return;
    const initial = createPendingDraft(row);
    update.reset();
    setEditing({ id: row.id, initial, form: initial });
  }

  const [checkedIds, setCheckedIds] = useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = useState("");
  const [bulkSubcategory, setBulkSubcategory] = useState("");
  const [message, setMessage] = useState("");
  const bulkSubcategories = categories.data?.支出?.[bulkCategory] ?? [];
  const refresh = () => invalidateFinance(queryClient);
  const bulkUpdate = useMutation({
    mutationFn: () =>
      api.updateTransactions(checkedIds, {
        category: bulkCategory,
        subcategory: bulkSubcategory || null,
      }),
    onSuccess: async (result) => {
      setMessage(`已确认 ${result.updated_count} 笔支出的分类。`);
      setCheckedIds([]);
      setEditing(null);
      await refresh();
    },
    onError: () => {
      void refresh();
    },
  });
  const update = useMutation({
    mutationFn: ({ id, changes }: { id: number; changes: TransactionUpdate }) =>
      api.updateTransaction(id, changes),
    onSuccess: (updated) => {
      setEditing(null);
      setCheckedIds((ids) => ids.filter((id) => id !== updated.id));
      setMessage("分类已保存。");
      return refresh();
    },
  });
  const busy = update.isPending || bulkUpdate.isPending;
  return (
    <section className="page-stack">
      <UnsavedChanges dirty={dirty} busy={busy} />
      <header className="page-heading">
        <h2 className="section-title">待分类支出</h2>
        {pending.data && <span className="pending-count">{pending.data.length}</span>}
      </header>
      <Feedback message={message} error={bulkUpdate.error} />
      {Boolean(checkedIds.length) && (
        <form
          className="pending-bulk-panel"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && canDiscard(dirty)) bulkUpdate.mutate();
          }}
        >
          <p className="field-label">已选择 {checkedIds.length} 笔，统一确认分类为：</p>
          <div className="pending-bulk-fields">
            <Field label="批量主类别">
              <select
                required
                disabled={bulkUpdate.isPending}
                className={selectClass}
                value={bulkCategory}
                onChange={(event) => {
                  setBulkCategory(event.target.value);
                  setBulkSubcategory("");
                }}
              >
                <option value="">请选择</option>
                {Object.keys(categories.data?.支出 ?? {}).map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            </Field>
            {bulkSubcategories.length > 0 && (
              <Field label="批量子类别">
                <select
                  required
                  disabled={bulkUpdate.isPending}
                  className={selectClass}
                  value={bulkSubcategory}
                  onChange={(event) => setBulkSubcategory(event.target.value)}
                >
                  <option value="">请选择</option>
                  {bulkSubcategories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </Field>
            )}
            <Button
              type="submit"
              disabled={
                bulkUpdate.isPending ||
                update.isPending ||
                !bulkCategory ||
                (bulkSubcategories.length > 0 && !bulkSubcategory)
              }
            >
              {bulkUpdate.isPending ? "保存中…" : `确认 ${checkedIds.length} 笔分类`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={bulkUpdate.isPending}
              onClick={() => setCheckedIds([])}
            >
              取消选择
            </Button>
          </div>
        </form>
      )}
      {pending.isPending ? (
        <p className="muted-text">正在读取…</p>
      ) : pending.isError ? (
        <Feedback error={pending.error} />
      ) : !pending.data.length ? (
        <div className="pending-empty">暂无待处理支出。</div>
      ) : (
        <div className="pending-layout">
          <PendingTable
            rows={pending.data}
            checkedIds={checkedIds}
            selectedId={selected?.id}
            busy={busy}
            onCheck={setCheckedIds}
            onSelect={selectRow}
          />
          {selected && editing && (
            <PendingEditor
              form={editing.form}
              setForm={(form) => setEditing({ ...editing, form })}
              transaction={selected}
              categories={categories.data?.支出 ?? {}}
              saving={busy}
              error={update.error}
              onSave={(changes) => update.mutate({ id: selected.id, changes })}
            />
          )}
        </div>
      )}
    </section>
  );
}
