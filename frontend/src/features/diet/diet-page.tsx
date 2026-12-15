import { keys } from "@/api/query-keys";
import { Button } from "@radix-ui/themes";
import { today as localToday } from "@/lib/date";
import { date, dateLabel, shift, weekday, type DateRange } from "./calendar";
import { DietCalendar, DietRangePicker } from "./diet-calendar";
import { DietTimeline } from "./diet-timeline";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Download, Utensils } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Meal, type MealUpdate } from "@/api/client";
import { invalidateMeals } from "@/api/invalidate";
import { Feedback } from "@/components/form-fields";
import { RecordActions } from "@/components/record-actions";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRecordSelection } from "@/lib/use-record-selection";

import { BulkMealEditor } from "./bulk-editor";
import { MealEditor } from "./meal-editor";
import { exportMeals } from "./utils";
import "./diet-page.css";

const pageSize = 50;
export function DietPage() {
  const queryClient = useQueryClient();
  const meals = useQuery({ queryKey: keys.meals, queryFn: api.meals });
  const today = localToday();
  const [day, setDay] = useState(today);
  const [weekEnd, setWeekEnd] = useState(today);
  const [range, setRange] = useState<DateRange | null>(null);

  const [page, setPage] = useState(0);
  const [choosing, setChoosing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selection = useRecordSelection();
  const { setRowSelection, selectedIds } = selection;
  const [editing, setEditing] = useState<Meal | null>(null);
  const [bulkEditing, setBulkEditing] = useState(false);
  const filtered = useMemo(
    () =>
      (meals.data ?? [])
        .filter((meal) =>
          range
            ? (!range.start || meal.date >= range.start) && (!range.end || meal.date <= range.end)
            : meal.date === day,
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            (a.time || "24:00").localeCompare(b.time || "24:00") ||
            a.id - b.id,
        ),
    [meals.data, range, day],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const label = range
    ? range.start && range.end
      ? dateLabel(range.start, today) + " – " + dateLabel(range.end, today)
      : range.start
        ? dateLabel(range.start, today) + "起"
        : range.end
          ? "截至 " + dateLabel(range.end, today)
          : "全部日期"
    : dateLabel(day, today);
  const selected = (meals.data ?? []).filter((meal) => selectedIds.includes(meal.id));
  const refresh = () => {
    void invalidateMeals(queryClient);
    setEditing(null);
    setBulkEditing(false);
    setConfirmDelete(false);
    setRowSelection({});
  };
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: MealUpdate }) =>
      api.updateMeal(id, payload),
    onSuccess: refresh,
  });
  const deletion = useMutation({
    mutationFn: api.deleteMeals,
    onSuccess: refresh,
  });
  const openEditor = (meal: Meal) => {
    update.reset();
    setEditing(meal);
  };
  function clearSelection() {
    setPage(0);
    setChoosing(false);
    setRowSelection({});
  }
  function pickDay(next: string) {
    setDay(next);
    setRange(null);
    clearSelection();
  }
  return (
    <section className="page-stack diet-page">
      <header className="page-heading">
        <h1 className="page-title">饮食记录</h1>
        <div className="food-tools">
          <DietRangePicker
            range={range}
            weekEnd={weekEnd}
            onApply={(next) => {
              setRange(next);
              clearSelection();
            }}
          />{" "}
          <Button
            type="button"
            variant="surface"
            onClick={() => exportMeals(filtered)}
            disabled={!filtered.length}
          >
            <Download size={15} /> 导出
          </Button>
        </div>
      </header>
      <DietCalendar
        meals={meals.data}
        day={range ? null : day}
        weekEnd={weekEnd}
        today={today}
        onPick={(next, end) => {
          setWeekEnd(end);
          pickDay(next);
        }}
      />{" "}
      <div className="food-heading">
        <div>
          <h2>{label}</h2>
          <small>
            {!range &&
              (day === today
                ? "今天 · "
                : day === shift(today, -1)
                  ? "昨天 · "
                  : weekday.format(date(day)) + " · ")}
            {filtered.length} 条记录
          </small>
        </div>
        {range && (
          <Button type="button" size="1" variant="surface" onClick={() => pickDay(day)}>
            返回日历
          </Button>
        )}
        {filtered.length > 0 && (
          <Button
            type="button"
            size="1"
            variant="surface"
            aria-pressed={choosing}
            onClick={() => {
              setChoosing(!choosing);
              if (choosing) setRowSelection({});
            }}
          >
            {choosing ? "完成选择" : "批量选择"}
          </Button>
        )}
      </div>
      {meals.isPending ? (
        <p className="muted-text" role="status">
          正在读取…
        </p>
      ) : meals.isError ? (
        <Feedback error={meals.error} />
      ) : visible.length ? (
        <>
          <DietTimeline
            visible={visible}
            today={today}
            range={Boolean(range)}
            choosing={choosing}
            selection={selection}
            openEditor={openEditor}
          />{" "}
          {pageCount > 1 && (
            <div className="pagination-controls">
              <Button
                type="button"
                variant="surface"
                size="1"
                disabled={!currentPage}
                onClick={() => setPage(currentPage - 1)}
              >
                上一页
              </Button>
              <span>
                第 {currentPage + 1} / {pageCount} 页
              </span>
              <Button
                type="button"
                variant="surface"
                size="1"
                disabled={currentPage + 1 >= pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                下一页
              </Button>
            </div>
          )}
        </>
      ) : (
        <div className="food-empty">
          <Utensils size={20} />
          <strong>这段时间还没有饮食记录</strong>
          <Link to="/record">
            前往随手记 <ArrowUpRight size={15} />
          </Link>
        </div>
      )}
      <Dialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (!open && !deletion.isPending) setConfirmDelete(false);
        }}
      >
        <DialogContent layout="center" busy={deletion.isPending}>
          <DialogHeader>
            <DialogTitle>删除选中的 {selectedIds.length} 条饮食记录？</DialogTitle>
            <DialogDescription>删除后无法通过页面恢复。</DialogDescription>
          </DialogHeader>
          <Feedback error={deletion.error} />
          <div className="food-dialog-actions">
            <Button
              type="button"
              variant="surface"
              disabled={deletion.isPending}
              onClick={() => setConfirmDelete(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              color="red"
              disabled={deletion.isPending || !selectedIds.length}
              onClick={() => deletion.mutate(selectedIds)}
            >
              删除记录
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <RecordActions
        count={selectedIds.length}
        busy={deletion.isPending}
        error={deletion.error}
        onEdit={() => (selected.length === 1 ? openEditor(selected[0]!) : setBulkEditing(true))}
        onDelete={() => {
          if (selectedIds.length) {
            deletion.reset();
            setConfirmDelete(true);
          }
        }}
        onClear={() => setRowSelection({})}
      />
      {editing && (
        <MealEditor
          key={editing.id}
          meal={editing}
          saving={update.isPending}
          error={update.error}
          onSave={(payload) => update.mutate({ id: editing.id, payload })}
          onClose={() => setEditing(null)}
        />
      )}
      {bulkEditing && (
        <BulkMealEditor meals={selected} onClose={() => setBulkEditing(false)} onSaved={refresh} />
      )}
    </section>
  );
}
