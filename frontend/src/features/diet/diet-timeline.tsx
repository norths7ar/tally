import { Checkbox } from "@radix-ui/themes";
import { Coffee, Moon, Pencil, Sun, Sunrise, Utensils } from "lucide-react";
import type { Meal } from "@/api/client";
import type { useRecordSelection } from "@/lib/use-record-selection";
import { cn } from "@/lib/utils";
import { dateLabel } from "./calendar";
import { foodLabel } from "./utils";
const mealKinds = new Map([
  ["早餐", { icon: Sunrise, tone: "breakfast" }],
  ["午餐", { icon: Sun, tone: "lunch" }],
  ["晚餐", { icon: Moon, tone: "dinner" }],
  ["加餐", { icon: Coffee, tone: "snack" }],
]);

export function DietTimeline({
  visible,
  today,
  range,
  choosing,
  selection,
  openEditor,
}: {
  visible: Meal[];
  today: string;
  range: boolean;
  choosing: boolean;
  selection: ReturnType<typeof useRecordSelection>;
  openEditor: (meal: Meal) => void;
}) {
  const { rowSelection, setRowSelection, rowEvents } = selection;
  const groups = new Map<string, Meal[]>();
  for (const meal of visible) {
    const records = groups.get(meal.date);
    if (records) records.push(meal);
    else groups.set(meal.date, [meal]);
  }
  return (
    <>
      {" "}
      {choosing && (
        <label className="food-select-all">
          <Checkbox
            aria-label="选择当前页"
            checked={
              visible.every((meal) => rowSelection[meal.id]) ||
              (visible.some((meal) => rowSelection[meal.id]) && "indeterminate")
            }
            onCheckedChange={(checked) =>
              setRowSelection((current) => {
                const next = { ...current };
                for (const meal of visible) {
                  if (checked) next[meal.id] = true;
                  else delete next[meal.id];
                }
                return next;
              })
            }
          />
          选择当前页
        </label>
      )}
      {[...groups].map(([group, items]) => (
        <section className="food-journal" key={group} aria-label={dateLabel(group, today)}>
          {range && <h3>{dateLabel(group, today)}</h3>}
          {items.map((meal) => {
            const kind = mealKinds.get(meal.meal_type ?? "") ?? {
              icon: Utensils,
              tone: "snack",
            };
            const Icon = kind.icon;
            const foods = meal.foods.map(foodLabel);
            if (!foods.length && meal.description) foods.push(meal.description);
            return (
              <div
                key={meal.id}
                className={cn("food-meal", kind.tone)}
                data-selected={Boolean(rowSelection[meal.id])}
                {...rowEvents(meal.id, () => openEditor(meal))}
              >
                <span className="food-meal-mark" aria-hidden="true">
                  <Icon />
                </span>
                <div className="food-meal-time">
                  <strong>{meal.meal_type || "随手记"}</strong>
                  {meal.time ? (
                    <time dateTime={meal.time}>{meal.time.slice(0, 5)}</time>
                  ) : (
                    <small>—</small>
                  )}
                </div>
                <button
                  type="button"
                  className="food-meal-body"
                  aria-label={`编辑 ${foods.join("、") || "饮食记录"}`}
                  onClick={() => openEditor(meal)}
                >
                  <span className="food-dishes">
                    {foods.map((food, index) => (
                      <b key={index}>{food}</b>
                    ))}
                  </span>
                  {meal.notes && <small>{meal.notes}</small>}
                  <span className="food-edit" aria-hidden="true">
                    <Pencil size={15} />
                  </span>
                </button>
                {choosing && (
                  <Checkbox
                    aria-label={`选择 ${foods.join("、") || "饮食记录"}`}
                    checked={Boolean(rowSelection[meal.id])}
                    onCheckedChange={(checked) =>
                      setRowSelection((current) => ({
                        ...current,
                        [meal.id]: checked === true,
                      }))
                    }
                  />
                )}
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
