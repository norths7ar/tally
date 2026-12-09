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
}

export const deliveryActive = (phase: DeliveryPhase) =>
  phase === "opening" || phase === "verifying" || phase === "sending";
