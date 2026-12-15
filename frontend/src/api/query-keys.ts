const ledger = ["ledger"] as const;
const capture = ["capture"] as const;
export const keys = {
  settings: ["settings"],
  summary: ["home", "summary"],
  ledger,
  transactions: [...ledger, "transactions"],
  pendingTransactions: [...ledger, "pending"],
  plans: [...ledger, "plans"],
  analysis: [...ledger, "analysis"],
  meals: ["diet", "meals"],
  capture,
  pendingCapture: [...capture, "pending"],
  history: [...capture, "history"],
} as const;
