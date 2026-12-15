import { keys } from "@/api/query-keys";
import { queryOptions, skipToken, useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, settingsApi, type Settings } from "@/api/client";
import { useSectionRevision } from "./use-section-revision";

export type ModelSettings = Settings["model"];
export type ModelConnection = ModelSettings["connections"][number];
export type ModelPreset = ModelSettings["presets"][number];

export const taskGroups = [
  {
    label: "随手记",
    tasks: [
      ["batch_blocks", "批量分块", "把一段随手记拆成可分别处理的事项。"],
      ["expense_classifier", "消费分类", "为支出选出合适的类别。"],
      ["diet_extractor", "饮食提取", "从记录中提取食物、饮品和餐顿。"],
      ["batch_finance_events", "财务事件", "识别金额、退款或转账等账目事件。"],
    ],
  },
  {
    label: "求职",
    tasks: [
      ["job_extractor", "岗位提取", "把 JD 整理成岗位信息。"],
      ["job_matcher", "岗位匹配", "结合求职资料评估岗位，并生成首次问候语。"],
      ["job_followup", "岗位追问", "回答针对当前岗位或评估结果的问题。"],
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

export function catalogOptions(connection?: ModelConnection) {
  return queryOptions({
    queryKey: [
      "model-catalog",
      connection?.id,
      connection?.base_url,
      connection?.api_key_configured,
    ],
    queryFn: connection
      ? () =>
          settingsApi.discoverModels({
            id: connection.id,
            name: connection.name,
            base_url: connection.base_url,
          })
      : skipToken,
    staleTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function modelParameters(preset: ModelPreset) {
  return [
    "推理：" + thinkingOptions[preset.thinking],
    preset.max_tokens !== null && preset.max_tokens + " Token",
    preset.timeout + " 秒",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function modelLabel(settings: ModelSettings, preset: ModelPreset) {
  const connection = settings.connections.find((item) => item.id === preset.connection_id);
  const sameModel = settings.presets.filter(
    (item) => item.connection_id === preset.connection_id && item.model === preset.model,
  );
  const parts = [preset.model];
  if (
    settings.presets.some(
      (item) => item.model === preset.model && item.connection_id !== preset.connection_id,
    )
  ) {
    parts.unshift(connection?.name ?? preset.connection_id);
  }
  let matches = sameModel;
  const fields = [
    [
      "thinking",
      preset.thinking === "default" ? "默认推理" : thinkingOptions[preset.thinking] + "推理",
    ],
    ["max_tokens", preset.max_tokens === null ? "默认上限" : preset.max_tokens + " Token"],
    ["timeout", preset.timeout + " 秒"],
  ] as const;
  for (const [key, label] of fields) {
    const remaining = matches.filter((item) => item[key] === preset[key]);
    if (remaining.length < matches.length) parts.push(label);
    matches = remaining;
    if (matches.length === 1) break;
  }
  if (matches.length > 1) parts.push("配置 " + (matches.indexOf(preset) + 1));
  return parts.join(" · ");
}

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
    onSuccess: (next, variables) => {
      for (const connection of next.model.connections) {
        const before = settings.model.connections.find((item) => item.id === connection.id);
        if (
          before?.base_url !== connection.base_url ||
          variables.api_keys?.[connection.id] !== undefined
        ) {
          queryClient.removeQueries({ queryKey: ["model-catalog", connection.id] });
          void queryClient.prefetchQuery(catalogOptions(connection));
        }
      }
      baseline.accept(JSON.stringify(next.model), next.revision);
      reset(next);
      queryClient.setQueryData(keys.settings, next);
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
      queryClient.setQueryData(keys.settings, next);
    },
  };
}

export function useModelDelete(settings: Settings) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (model: ModelSettings) => settingsApi.model({ revision: settings.revision, model }),
    onSuccess: (next) => queryClient.setQueryData(keys.settings, next),
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void queryClient.refetchQueries({ queryKey: keys.settings });
      }
    },
  });
}
