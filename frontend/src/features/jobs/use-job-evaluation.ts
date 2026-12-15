import { jobKeys } from "./job-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/api/client";
import {
  jobsApi,
  type IntakeCreate,
  type IntakeSave,
  type JobDetail,
  type JobIntake,
} from "@/api/jobs";
import { JOB_POLL_INTERVAL } from "./job-options";

export type EvaluationStage =
  { kind: "compose" } | { kind: "review"; intake: JobIntake } | { kind: "result"; jobId: number };

export function useJobEvaluation(
  stage: EvaluationStage,
  change: (next: EvaluationStage) => void,
  onEvaluated: (job: JobDetail) => void,
) {
  const queryClient = useQueryClient();
  const activeIntake = stage.kind === "review" ? stage.intake : null;
  function onSelectIntake(intake: JobIntake) {
    queryClient.setQueryData(jobKeys.intake(intake.id), intake);
    change({ kind: "review", intake });
  }
  const intakes = useQuery({
    queryKey: jobKeys.intakes,
    queryFn: jobsApi.intakes,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state: { data } }) =>
      data?.some((item) => item.status === "pending") ? JOB_POLL_INTERVAL : false,
  });

  function refreshIntakes() {
    void queryClient.invalidateQueries({ queryKey: jobKeys.intakes });
  }

  function removeIntake(id: number) {
    change({ kind: "compose" });
    queryClient.setQueryData<JobIntake[]>(jobKeys.intakes, (list) =>
      list?.filter((item) => item.id !== id),
    );
    refreshIntakes();
  }

  const [revision, setRevision] = useState(0);
  const [phase, setPhase] = useState<"preparing" | "analyzing" | null>(null);
  const [submitted, setSubmitted] = useState<IntakeCreate | null>(null);
  const [handoffError, setHandoffError] = useState<Error | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState<number | null>(null);
  function complete(job: JobDetail) {
    setHandoffError(null);
    change({ kind: "result", jobId: job.id });
    onEvaluated(job);
  }
  const evaluate = useMutation({
    mutationFn: async (body: IntakeCreate) => {
      setPhase("preparing");
      const intake = await jobsApi.prepare(body);
      if (intake.status === "saved" && intake.job_id !== null) {
        return { kind: "evaluated" as const, job: await jobsApi.detail(intake.job_id) };
      }
      if (intake.status === "ready" && intake.candidates.length === 0 && intake.fields !== null) {
        setPhase("analyzing");
        try {
          const job = await jobsApi.saveIntake(intake.id, {
            decision: "new_analyze",
            fields: intake.fields,
            encounter: intake.encounter,
          });
          return { kind: "evaluated" as const, job };
        } catch (error) {
          if (error instanceof ApiError && error.status === 422) {
            return {
              kind: "intake" as const,
              intake,
              error,
            };
          }
          const refreshed = await jobsApi.intake(intake.id).catch(() => null);
          if (refreshed?.status === "saved" && refreshed.job_id !== null) {
            return { kind: "evaluated" as const, job: await jobsApi.detail(refreshed.job_id) };
          }
          return {
            kind: "intake" as const,
            intake: refreshed ?? intake,
            error: error instanceof Error ? error : new Error("保存并分析失败"),
          };
        }
      }
      return { kind: "intake" as const, intake, error: null };
    },
    onSuccess: (outcome) => {
      setPhase(null);
      setSubmitted(null);
      refreshIntakes();
      if (outcome.kind === "evaluated") {
        complete(outcome.job);
      } else {
        setHandoffError(outcome.error);
        onSelectIntake(outcome.intake);
        setRevision((value) => value + 1);
      }
    },
    onError: (error) => {
      setPhase(null);
      if (error instanceof ApiError && [400, 413, 422].includes(error.status)) {
        setSubmitted(null);
      }
      refreshIntakes();
    },
  });

  const retryPrepare = useMutation({
    mutationFn: (id: number) => jobsApi.retryIntake(id),
    onSuccess: (intake) => {
      setHandoffError(null);
      onSelectIntake(intake);
      setRevision((value) => value + 1);
      refreshIntakes();
    },
    onError: refreshIntakes,
  });

  const save = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: IntakeSave }) => {
      try {
        return await jobsApi.saveIntake(id, body);
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) throw error;
        const status = await jobsApi.intake(id).catch(() => null);
        if (status?.status === "saved" && status.job_id !== null) {
          return jobsApi.detail(status.job_id);
        }
        throw error;
      }
    },
    onSuccess: (job) => {
      refreshIntakes();
      complete(job);
    },
    onError: refreshIntakes,
  });

  const discard = useMutation({
    mutationFn: jobsApi.discardIntake,
    onSuccess: (_, id) => {
      setConfirmDiscard(null);
      setHandoffError(null);
      removeIntake(id);
    },
  });

  const busy = evaluate.isPending || retryPrepare.isPending || save.isPending || discard.isPending;
  const activeId = activeIntake?.id;
  const pendingIntake = activeIntake?.status === "pending";
  const progress = useQuery({
    queryKey: jobKeys.intake(activeId),
    queryFn: () => (activeId === undefined ? null : jobsApi.intake(activeId)),
    enabled: pendingIntake && !busy,
    refetchInterval: ({ state: { data } }) =>
      pendingIntake && !busy && (data?.status ?? "pending") === "pending"
        ? JOB_POLL_INTERVAL
        : false,
  });
  const currentIntake = pendingIntake ? (progress.data ?? activeIntake) : activeIntake;

  function clearReview() {
    setHandoffError(null);
    save.reset();
    retryPrepare.reset();
  }
  function select(item: JobIntake) {
    clearReview();
    setSubmitted(null);
    evaluate.reset();
    onSelectIntake(item);
    setRevision((value) => value + 1);
  }
  function reset() {
    clearReview();
    change({ kind: "compose" });
  }
  return {
    intakes,
    currentIntake,
    busy,
    select,
    reset,
    review: {
      revision,
      retrying: retryPrepare.isPending,
      saving: save.isPending,
      error: save.error ?? retryPrepare.error ?? handoffError,
      save(id: number, body: IntakeSave) {
        save.mutate({ id, body });
      },
      retry(id: number) {
        clearReview();
        retryPrepare.mutate(id);
      },
    },
    discard,
    confirmDiscard,
    setConfirmDiscard,
    submission: {
      phase,
      submitted: submitted !== null,
      busy: evaluate.isPending,
      error: evaluate.error,
      submit(payload: Omit<IntakeCreate, "request_id">) {
        // A retry must reuse the original request ID and payload until the user edits.
        const body = submitted ?? { ...payload, request_id: crypto.randomUUID() };
        setSubmitted(body);
        evaluate.mutate(body);
      },
      edit() {
        setSubmitted(null);
        evaluate.reset();
      },
    },
  };
}
