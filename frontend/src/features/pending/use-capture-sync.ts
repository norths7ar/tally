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
      void client.invalidateQueries({ queryKey: ["ledger"] });
      void client.invalidateQueries({ queryKey: ["diet"] });
      void client.invalidateQueries({ queryKey: ["home"] });
      void client.invalidateQueries({ queryKey: ["capture", "suggestions"] });
    }
    if (token !== undefined) lastToken.current = token;
  }, [client, token]);

  return pending.data?.pending_count ?? 0;
}
