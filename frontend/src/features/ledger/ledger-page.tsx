import { keys } from "@/api/query-keys";
import { IconButton } from "@radix-ui/themes";
import { transactionColumns } from "./columns";
import { LedgerFilters } from "./ledger-filters";
import { LedgerTable } from "./ledger-table";
import { useLedgerFilters } from "./use-ledger-filters";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api, settingsApi, type Transaction } from "@/api/client";
import { invalidateFinance } from "@/api/invalidate";
import { RecordActions } from "@/components/record-actions";

import { useRecordSelection } from "@/lib/use-record-selection";
import { csvCell, formatMoney, signedExpense } from "./utils";
import { BulkTransactionEditor } from "./bulk-editor";
import { TransactionEditor } from "./transaction-editor";
import "./ledger-page.css";

export function LedgerPage() {
  const [params] = useSearchParams();
  if (params.get("tab") === "plans") {
    const next = new URLSearchParams(params);
    next.delete("tab");
    return <Navigate to={{ pathname: "/record", search: next.toString() }} replace />;
  }
  return <LedgerTransactions />;
}

function LedgerTransactions() {
  const queryClient = useQueryClient();
  const transactions = useQuery({
    queryKey: keys.transactions,
    queryFn: api.transactions,
  });
  const categories = useQuery({
    queryKey: keys.settings,
    queryFn: settingsApi.get,
    select: (settings) => settings.records.categories,
  });
  const [sorting, setSorting] = useState<SortingState>([{ id: "date", desc: true }]);
  const { rowSelection, setRowSelection, selectedIds } = useRecordSelection();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [bulkEditing, setBulkEditing] = useState(false);

  const allRows = transactions.data ?? emptyTransactions;
  const filters = useLedgerFilters(allRows);
  const {
    filteredRows,
    categoryFilter,
    search,
    subcategoryFilter,
    typeFilter,
    startDate,
    endDate,
    coveredOnly,
  } = filters;
  const expense = filteredRows.reduce(
    (cents, row) =>
      cents +
      (row.type === "支出" || (row.category === "退款" && row.refund_for_id != null)
        ? signedExpense(row)
        : 0),
    0,
  );
  const net = filteredRows.reduce((cents, row) => cents + signedExpense(row), 0);
  const monthLabel = filters.activeMonth
    ? new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long" }).format(
        new Date(`${filters.activeMonth}T12:00:00`),
      )
    : "自定义日期";
  const table = useReactTable({
    data: filteredRows,
    columns: transactionColumns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getRowId: (row) => String(row.id),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 50 } },
  });

  useEffect(() => {
    table.setPageIndex(0);
    setRowSelection({});
  }, [
    categoryFilter,
    search,
    subcategoryFilter,
    table,
    typeFilter,
    startDate,
    endDate,
    coveredOnly,
    setRowSelection,
  ]);

  const selectedRecord =
    selectedIds.length === 1 ? (allRows.find((row) => row.id === selectedIds[0]) ?? null) : null;
  const selectedRecords = allRows.filter((row) => selectedIds.includes(row.id));

  const deletion = useMutation({
    mutationFn: api.deleteTransactions,
    onSuccess: (_, ids) => {
      void invalidateFinance(queryClient);
      queryClient.setQueryData<Transaction[]>(keys.transactions, (current = []) =>
        current.filter((row) => !ids.includes(row.id)),
      );
      setRowSelection({});
    },
  });

  const deleteSelected = () => {
    if (!selectedIds.length) return;
    if (window.confirm(`确定删除选中的 ${selectedIds.length} 条记录吗？`)) {
      deletion.mutate(selectedIds);
    }
  };

  const exportCsv = () => {
    const header = ["ID", "日期", "类型", "描述", "金额", "主类别", "子类别", "备注"];
    const body = filteredRows.map((row) => [
      row.id,
      row.date,
      row.type,
      row.description,
      row.amount,
      row.category ?? "",
      row.subcategory ?? "",
      row.notes ?? "",
    ]);
    const csv = [header, ...body].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    link.download = "transactions.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section className="page-stack ledger-page">
      <header className="page-heading ledger-heading">
        <h1 className="page-title">账目</h1>
        <div className="ledger-month">
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            aria-label="上一月"
            onClick={() => filters.selectMonth(-1, true)}
          >
            <ChevronLeft size={18} />
          </IconButton>
          <strong>{monthLabel}</strong>
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            aria-label="下一月"
            onClick={() => filters.selectMonth(1, true)}
          >
            <ChevronRight size={18} />
          </IconButton>
        </div>
      </header>
      <div className="ledger-statement">
        <div>
          <span>支出</span>
          <strong>{formatMoney(expense / 100)}</strong>
        </div>
        <div>
          <span>收入</span>
          <b>{formatMoney((expense - net) / 100)}</b>
        </div>
        <div>
          <span>净支出</span>
          <b>{formatMoney(net / 100)}</b>
        </div>
        <Link to="/analysis">
          开销分析 <ArrowUpRight size={16} aria-hidden />
        </Link>
        <svg viewBox="0 0 520 160" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 17 }, (_, i) => (
            <path
              key={i}
              d={`M-10 ${160 + i * 3} Q90 ${166 - i * 3} 198 ${108 + i * 3} T395 ${62 + i * 4} T560 ${18 + i * 6}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1"
            />
          ))}
        </svg>
      </div>

      <LedgerFilters filters={filters} table={table} onExport={exportCsv} />
      <LedgerTable
        table={table}
        rowCount={filteredRows.length}
        pending={transactions.isPending}
        error={transactions.error}
        onEdit={setEditing}
      />

      <RecordActions
        count={selectedIds.length}
        busy={deletion.isPending}
        error={deletion.error}
        onEdit={() => (selectedRecord ? setEditing(selectedRecord) : setBulkEditing(true))}
        onDelete={deleteSelected}
        onClear={() => setRowSelection({})}
      />

      {bulkEditing && (
        <BulkTransactionEditor
          transactions={selectedRecords}
          categories={categories.data ?? {}}
          onClose={() => setBulkEditing(false)}
          onSaved={(changes) => {
            invalidateFinance(queryClient);
            queryClient.setQueryData<Transaction[]>(keys.transactions, (current = []) =>
              current.map((row) =>
                selectedIds.includes(row.id)
                  ? {
                      ...row,
                      ...changes,
                      reviewed:
                        "category" in changes || "subcategory" in changes ? true : row.reviewed,
                    }
                  : row,
              ),
            );
            setBulkEditing(false);
            setRowSelection({});
          }}
        />
      )}

      {editing && (
        <TransactionEditor
          transaction={editing}
          transactions={allRows}
          categories={categories.data ?? {}}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            invalidateFinance(queryClient);
            queryClient.setQueryData<Transaction[]>(keys.transactions, (current = []) =>
              current.map((row) => (row.id === updated.id ? updated : row)),
            );
            setEditing(null);
          }}
          onRefresh={() => {
            void invalidateFinance(queryClient);
            setRowSelection({});
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

const emptyTransactions: Transaction[] = [];
