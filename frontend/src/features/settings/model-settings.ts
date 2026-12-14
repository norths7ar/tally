import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, settingsApi, type Settings } from "@/api/client";
import { settingsQueryKey, useSectionRevision } from "./use-section-revision";

export type ModelSettings = Settings["model"];
export type ModelConnection = ModelSettings["connections"][number];
export type ModelPreset = ModelSettings["presets"][number];

export const taskGroups = [
  {
    label: "日常记录",
    tasks: [
      ["batch_blocks", "批量分块"],
      ["expense_classifier", "消费分类"],
      ["diet_extractor", "饮食提取"],
      ["batch_finance_events", "财务事件"],
    ],
  },
  {
    label: "求职",
    tasks: [
      ["job_extractor", "岗位提取"],
      ["job_matcher", "岗位匹配"],
      ["job_followup", "岗位追问"],
    ],
  },
] as const;

export const thinkingOptions = {
  default: "服务商默认",
  none: "关闭",
  minimal: "极低",
  low: "低",
  medium: "中",
  high: "高",
  xhigh: "极高",
} satisfies Record<ModelPreset["thinking"], string>;

export function createModelId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function useModelSave(
  settings: Settings,
  dirty: boolean,
  reset: (next: Settings) => void,
  close?: () => void,
) {
  const queryClient = useQueryClient();
  const signature = JSON.stringify(settings.model);
  const baseline = useSectionRevision(signature, settings.revision, dirty, () => reset(settings));
  const mutation = useMutation({
    mutationFn: settingsApi.model,
    gcTime: 0,
    onSuccess: (next) => {
      baseline.accept(JSON.stringify(next.model), next.revision);
      reset(next);
      queryClient.setQueryData(settingsQueryKey, next);
      close?.();
    },
  });

  return {
    pending: mutation.isPending,
    error: mutation.error,
    saved: mutation.isSuccess,
    submit: (model: ModelSettings, apiKeys?: Record<string, string>) =>
      mutation.mutate({ revision: baseline.revision(), model, api_keys: apiKeys }),
    reload: async () => {
      const next = await settingsApi.get();
      baseline.accept(JSON.stringify(next.model), next.revision);
      reset(next);
      mutation.reset();
      queryClient.setQueryData(settingsQueryKey, next);
    },
  };
}

export function useModelDelete(settings: Settings) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (model: ModelSettings) => settingsApi.model({ revision: settings.revision, model }),
    onSuccess: (next) => queryClient.setQueryData(settingsQueryKey, next),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.refetchQueries({ queryKey: settingsQueryKey });
      }
    },
  });
}
