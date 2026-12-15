import { keys } from "@/api/query-keys";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

export function useCapturePending() {
  return useQuery({
    queryKey: keys.pendingCapture,
    queryFn: api.capturePending,
    refetchInterval: (query) => (query.state.data?.processing_count ? 1500 : 5000),
  });
}
