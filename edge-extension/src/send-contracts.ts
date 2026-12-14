export type DeliveryPhase = "opening" | "verifying" | "sending" | "sent" | "failed" | "uncertain";

export interface DeliveryState {
  id: string;
  jobId: number;
  origin: string;
  jobUrl: string;
  title: string;
  company: string;
  contact: string;
  text: string;
  phase: DeliveryPhase;
  message: string;
  updatedAt: string;
  sourceTabId: number;
  workTabId?: number;
  chatTabId?: number;
  statusRecorded?: boolean;
  dismissed?: boolean;
}

export const deliveryActive = (phase: DeliveryPhase) =>
  phase === "opening" || phase === "verifying" || phase === "sending";

export function deliveryNoticeRemaining(item: DeliveryState, now = Date.now()): number {
  if (item.dismissed) return 0;
  if (item.phase !== "sent" || !item.statusRecorded) return Infinity;
  return Math.max(0, Date.parse(item.updatedAt) + 10000 - now);
}
