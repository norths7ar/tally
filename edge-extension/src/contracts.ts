import type { JobSnapshot } from "./extract.js";
import type { Job, VisitResult } from "./api.js";
import type { DeliveryState } from "./send-contracts.js";

export interface PanelState {
  enabled: boolean;
  origin: string;
  snapshot?: JobSnapshot;
  result?: VisitResult;
  error: string;
  pending: number;
  failedVisits?: Array<{
    requestId: string;
    role: string;
    company: string;
    observedAt: string;
    error: string;
  }>;
  analysisBusy: boolean;
  analysisError: string;
  analysisJobId?: number;
  delivery?: DeliveryState;
  events: Array<{ at: string; message: string }>;
}
export type PanelCommand =
  | { type: "dismiss-delivery"; tabId: number; deliveryId: string }
  | { type: "retry-visit" | "discard-visit"; tabId: number; requestId: string }
  | { type: "attach" | "state" | "retry" | "refresh"; tabId: number }
  | { type: "analyze"; tabId: number; jobId: number }
  | {
      type: "send-greeting";
      tabId: number;
      jobId: number;
      text: string;
      requestId: string;
      expected: Pick<JobSnapshot, "jobUrl" | "title" | "company" | "contact">;
    }
  | {
      type: "update-job";
      tabId: number;
      jobId: number;
      status?: Job["status"];
      notes?: string;
      salary?: string;
    }
  | { type: "toggle"; tabId: number; enabled: boolean }
  | { type: "configure"; tabId: number; origin: string };
export type PageMessage =
  | { type: "observation"; viewId: string; snapshot: JobSnapshot }
  | { type: "reading"; error: string };
export type Reply = { ok: true; state: PanelState } | { ok: false; error: string };
