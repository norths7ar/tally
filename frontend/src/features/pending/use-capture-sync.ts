import { invalidateProcessedRecords } from "@/api/invalidate";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCapturePending } from "./use-capture-pending";

export function useCaptureSync() {
  const pending = useCapturePending();
  const client = useQueryClient();
  const lastToken = useRef<string | null>(null);
  const token = pending.data?.change_token;

  useEffect(() => {
    if (token !== undefined && lastToken.current !== null && lastToken.current !== token) {
      void invalidateProcessedRecords(client);
    }
    if (token !== undefined) lastToken.current = token;
  }, [client, token]);

  return pending.data?.pending_count ?? 0;
}
