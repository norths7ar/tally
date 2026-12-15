import type { Transaction } from "@/api/client";

export function unique(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort();
}

export function commonValue<T>(values: T[]): T | undefined {
  if (!values.length) return undefined;
  return values.every((value) => Object.is(value, values[0])) ? values[0] : undefined;
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
  }).format(value);
}

export function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("en-CA").format(value);
}

export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export function confirmOtherEdits(dirty: boolean) {
  return !dirty || window.confirm("保存此项后将关闭窗口，并放弃其他表单的修改。继续吗？");
}

export const transactionTypes = ["支出", "收入", "迁移"] as const;

export function signedExpense(row: Transaction) {
  const cents = Math.round(row.amount * 100);
  if (row.type === "支出") return cents;
  if (row.type === "收入") return -cents;
  return 0;
}
