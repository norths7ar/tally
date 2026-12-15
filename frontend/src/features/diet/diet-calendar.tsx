import { Button, IconButton } from "@radix-ui/themes";
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import type { Meal } from "@/api/client";

import { Field } from "@/components/form-fields";
import { DateInput } from "@/components/ui/date-input";
import { date, dateLabel, shift, weekday, type DateRange } from "./calendar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function DietCalendar({
  meals,
  day,
  today,
  weekEnd,
  onPick,
}: {
  meals: Meal[] | undefined;
  day: string | null;
  today: string;
  weekEnd: string;
  onPick: (date: string, weekEnd: string) => void;
}) {
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const meal of meals ?? []) result.set(meal.date, (result.get(meal.date) ?? 0) + 1);
    return result;
  }, [meals]);
  const first = shift(weekEnd, -6);
  const days = Array.from({ length: 7 }, (_, index) => shift(first, index));
  function stepWeek(delta: number) {
    const next = shift(weekEnd, delta * 7);
    const end = next > today ? today : next;

    const nextDay = shift(day ?? weekEnd, delta * 7);
    onPick(nextDay < shift(end, -6) || nextDay > end ? end : nextDay, end);
  }
  return (
    <section className="food-week" aria-label="饮食日历">
      <div className="food-week-head">
        <strong>
          {dateLabel(first, today)} – {dateLabel(weekEnd, today)}
        </strong>
        <div>
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            onClick={() => stepWeek(-1)}
            aria-label="上一周"
          >
            <ChevronLeft />
          </IconButton>
          <IconButton
            type="button"
            size="2"
            variant="ghost"
            onClick={() => stepWeek(1)}
            aria-label="下一周"
            disabled={weekEnd >= today}
          >
            <ChevronRight />
          </IconButton>
        </div>
      </div>
      <div className="food-days">
        {days.map((value) => {
          const count = counts.get(value) ?? 0;
          return (
            <button
              type="button"
              key={value}
              aria-pressed={value === day}
              aria-label={dateLabel(value, today) + "，" + count + " 条记录"}
              onClick={() => onPick(value, weekEnd)}
            >
              <small>
                {value === today ? "今天" : weekday.format(date(value)).replace("星期", "周")}
              </small>
              <b>{date(value).getDate()}</b>
              <span aria-hidden="true">{"●".repeat(Math.min(3, count))}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
export function DietRangePicker({
  range,
  weekEnd,
  onApply,
}: {
  range: DateRange | null;
  weekEnd: string;
  onApply: (range: DateRange) => void;
}) {
  const [rangeDraft, setRangeDraft] = useState<DateRange | null>(null);
  return (
    <>
      {" "}
      <Button
        type="button"
        variant="surface"
        onClick={() => setRangeDraft(range ?? { start: shift(weekEnd, -6), end: weekEnd })}
      >
        <CalendarDays size={15} /> 日期范围
      </Button>
      <Dialog
        open={rangeDraft !== null}
        onOpenChange={(open) => {
          if (!open) setRangeDraft(null);
        }}
      >
        {rangeDraft && (
          <DialogContent layout="center">
            <DialogHeader>
              <DialogTitle>日期范围</DialogTitle>
              <DialogDescription>留空表示不限开始或结束日期。</DialogDescription>
            </DialogHeader>
            <form
              className="food-range-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (rangeDraft.start && rangeDraft.end && rangeDraft.start > rangeDraft.end) return;
                onApply(rangeDraft);
                setRangeDraft(null);
              }}
            >
              <Field label="开始日期">
                <DateInput
                  name="start"
                  value={rangeDraft.start}
                  max={rangeDraft.end || undefined}
                  onChange={(event) => setRangeDraft({ ...rangeDraft, start: event.target.value })}
                />
              </Field>
              <Field label="结束日期">
                <DateInput
                  name="end"
                  value={rangeDraft.end}
                  min={rangeDraft.start || undefined}
                  onChange={(event) => setRangeDraft({ ...rangeDraft, end: event.target.value })}
                />
              </Field>
              <div className="food-dialog-actions">
                <Button
                  variant="surface"
                  type="button"
                  onClick={() => {
                    onApply({ start: "", end: "" });
                    setRangeDraft(null);
                  }}
                >
                  全部日期
                </Button>
                <Button type="submit">查看</Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
