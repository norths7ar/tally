import { jobKeys } from "./job-keys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { jobsApi, type JobDetail } from "@/api/jobs";
import { JOB_POLL_INTERVAL } from "./job-options";

function hasPendingWork(job: JobDetail | null | undefined) {
  return (
    job?.analysis_status === "pending" ||
    job?.unfinished_questions.some((item) => item.status === "pending")
  );
}

export function useJobDetail(id: number | null, enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: jobKeys.detail(id),
    queryFn: async () => {
      if (id === null) return null;
      const previous = client.getQueryData<JobDetail>(jobKeys.detail(id));
      const job = await jobsApi.detail(id);
      // Reconcile list summaries after recovery or externally initiated work as well as
      // local mutations. Pending polls alone do not keep refetching the whole list.
      if (
        !hasPendingWork(job) ||
        (previous?.analysis_status === "pending" && job.analysis_status !== "pending")
      ) {
        void client.invalidateQueries({ queryKey: jobKeys.lists });
      }
      return job;
    },
    enabled: enabled && id !== null,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) => (hasPendingWork(data) ? JOB_POLL_INTERVAL : false),
  });
}
