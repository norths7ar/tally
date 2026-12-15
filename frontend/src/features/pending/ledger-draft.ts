import type { Transaction } from "@/api/client";
export const pendingCategory = "待分类";
export function createPendingDraft(transaction: Transaction) {
  return {
    description: transaction.description,
    amount: transaction.amount,
    date: transaction.date,
    category: transaction.category || pendingCategory,
    subcategory: transaction.subcategory || pendingCategory,
    notes: transaction.notes || "",
  };
}
export type PendingDraft = ReturnType<typeof createPendingDraft>;
