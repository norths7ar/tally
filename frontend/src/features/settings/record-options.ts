import { z } from "zod";
import type { Settings } from "@/api/client";
export const categoryTypes = ["支出", "收入", "迁移"] as const;

export type CategoryType = (typeof categoryTypes)[number];

const labelsSchema = z
  .array(z.object({ value: z.string().trim().min(1, "标签不能为空") }))
  .superRefine((labels, context) => {
    const seen = new Set<string>();
    labels.forEach(({ value }, index) => {
      if (seen.has(value)) {
        context.addIssue({ code: "custom", path: [index, "value"], message: "标签不能重复" });
      }
      seen.add(value);
    });
  });

const categoryRowSchema = z.object({
  name: z.string().trim().min(1, "分类名称不能为空"),
  children: labelsSchema,
});

const categoryListSchema = z.array(categoryRowSchema).superRefine((rows, context) => {
  const names = new Set<string>();
  rows.forEach((row, index) => {
    if (names.has(row.name)) {
      context.addIssue({ code: "custom", path: [index, "name"], message: "分类名称不能重复" });
    }
    names.add(row.name);
  });
});

export const recordsSchema = z.object({
  支出: categoryListSchema,
  收入: categoryListSchema,
  迁移: categoryListSchema,
  meal_types: labelsSchema,
});

export type RecordFormValues = z.infer<typeof recordsSchema>;

export function recordValues(settings: Settings): RecordFormValues {
  const rows = (type: CategoryType) =>
    Object.entries(settings.records.categories[type] ?? {}).map(([name, children]) => ({
      name,
      children: children.map((value) => ({ value })),
    }));
  return {
    支出: rows("支出"),
    收入: rows("收入"),
    迁移: rows("迁移"),
    meal_types: settings.records.meal_types.map((value) => ({ value })),
  };
}

export function recordOptions(values: RecordFormValues): Settings["records"] {
  return {
    categories: Object.fromEntries(
      categoryTypes.map((type) => [
        type,
        Object.fromEntries(
          values[type].map((row) => [row.name, row.children.map(({ value }) => value)]),
        ),
      ]),
    ),
    meal_types: values.meal_types.map(({ value }) => value),
  };
}
