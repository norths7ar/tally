import type { Transaction } from "@/api/client";
import { createColumnHelper } from "@tanstack/react-table";

const column = createColumnHelper<Transaction>();

export const transactionColumns = [
  column.accessor("date", {}),
  column.accessor("type", {}),
  column.accessor("description", {}),
  column.accessor("amount", {}),
  column.accessor("category", {}),
  column.accessor("subcategory", {}),
  column.accessor("notes", {}),
];
