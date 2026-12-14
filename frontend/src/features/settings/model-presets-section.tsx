import { zodResolver } from "@hookform/resolvers/zod";
import { Badge, Button, Flex, Heading, Select, Text, TextField } from "@radix-ui/themes";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { settingsApi, type Settings } from "@/api/client";
import { Field, SaveFooter } from "./fields";
import { ModelDialog, ModelEntry, ModelError } from "./model-controls";
import {
  createModelId,
  type ModelPreset,
  thinkingOptions,
  useModelDelete,
  useModelSave,
} from "./model-settings";

const presetSchema = z.object({
  name: z.string().trim().min(1, "请输入配置名称"),
  connection_id: z.string().min(1, "请选择连接"),
  model: z.string().trim().min(1, "请输入模型 ID"),
  thinking: z.enum(["default", "none", "minimal", "low", "medium", "high", "xhigh"]),
  temperature: z.number().min(0, "不能小于 0").max(2, "不能大于 2").nullable(),
  max_tokens: z.number().int("请输入整数").positive("请输入正数"),
  timeout: z.number().positive("请输入正数"),
});

type PresetValues = z.infer<typeof presetSchema>;

export function ModelPresetsSection({ settings }: { settings: Settings }) {
  const [editor, setEditor] = useState<{ id: string; item?: ModelPreset }>();
  const remove = useModelDelete(settings);
  const { model } = settings;

  return (
    <section className="settings-section" aria-labelledby="settings-presets-title">
      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <Heading as="h2" id="settings-presets-title" size="4">
          模型配置
        </Heading>
        <Button
          size="2"
          disabled={model.connections.length === 0}
          onClick={() => setEditor({ id: createModelId() })}
        >
          <Plus size={16} /> 新增配置
        </Button>
      </Flex>
      <ModelError error={remove.error} />
      <ul className="model-settings-list">
        {model.presets.map((item) => {
          const isDefault = model.default_preset_id === item.id;
          const isAssigned = Object.values(model.assignments).includes(item.id);
          const connectionName = model.connections.find(
            (connection) => connection.id === item.connection_id,
          )?.name;
          return (
            <ModelEntry
              key={item.id}
              name={item.name}
              detail={`${connectionName} · ${item.model} · 推理：${thinkingOptions[item.thinking]}`}
              blocked={isDefault ? "全局默认配置" : isAssigned ? "有任务使用此配置" : undefined}
              pending={remove.isPending}
              onEdit={() => setEditor({ id: item.id, item })}
              onDelete={() =>
                remove.mutate({
                  ...model,
                  presets: model.presets.filter((preset) => preset.id !== item.id),
                })
              }
            >
              {isDefault && <Badge color="gray">默认</Badge>}
            </ModelEntry>
          );
        })}
      </ul>
      {editor && (
        <PresetEditor
          key={editor.id}
          {...editor}
          settings={settings}
          close={() => setEditor(undefined)}
        />
      )}
    </section>
  );
}

function presetValues(settings: Settings, item?: ModelPreset): PresetValues {
  const { model } = settings;
  return {
    name: item?.name ?? "",
    connection_id: item?.connection_id ?? model.connections[0]?.id ?? "",
    model: item?.model ?? "",
    thinking: item?.thinking ?? "default",
    temperature: item?.temperature ?? null,
    max_tokens: item?.max_tokens ?? 4096,
    timeout: item?.timeout ?? 120,
  };
}

function PresetEditor({
  id,
  item,
  settings,
  close,
}: {
  id: string;
  item?: ModelPreset;
  settings: Settings;
  close: () => void;
}) {
  const { model } = settings;
  const form = useForm<PresetValues>({
    defaultValues: presetValues(settings, item),
    resolver: zodResolver(presetSchema),
  });
  const { isDirty, errors } = form.formState;
  const save = useModelSave(
    settings,
    isDirty,
    (next) =>
      form.reset(
        presetValues(
          next,
          next.model.presets.find((preset) => preset.id === id),
        ),
      ),
    close,
  );
  const discover = useMutation({ mutationFn: settingsApi.discoverModels });
  const test = useMutation({ mutationFn: settingsApi.testModel });
  const busy = save.pending || discover.isPending || test.isPending;
  const connectionId = form.watch("connection_id");
  const connection = model.connections.find((entry) => entry.id === connectionId);
  const models = discover.data?.models ?? [];
  const testing = (values: PresetValues) => test.mutate({ preset: { id, ...values } });

  function submit(values: PresetValues) {
    const preset = { id, ...values };
    save.submit({
      ...model,
      presets: model.presets.some((entry) => entry.id === id)
        ? model.presets.map((entry) => (entry.id === id ? preset : entry))
        : [...model.presets, preset],
    });
  }

  return (
    <ModelDialog
      title={item ? "编辑模型配置" : "新增模型配置"}
      description="选择连接、模型和请求参数。测试生成会向所选模型发送一条简短请求。"
      busy={busy}
      onClose={close}
    >
      <form onSubmit={form.handleSubmit(submit)} onChange={() => test.reset()}>
        <fieldset disabled={busy} className="settings-fields">
          <div className="settings-grid">
            <Field label="配置名称" error={errors.name?.message}>
              <TextField.Root {...form.register("name")} placeholder="例如：日常记录" />
            </Field>
            <Field label="连接" error={errors.connection_id?.message}>
              <Controller
                name="connection_id"
                control={form.control}
                render={({ field }) => (
                  <Select.Root
                    value={field.value}
                    disabled={busy}
                    onValueChange={(value) => {
                      field.onChange(value);
                      discover.reset();
                      test.reset();
                    }}
                  >
                    <Select.Trigger />
                    <Select.Content>
                      {model.connections.map((entry) => (
                        <Select.Item key={entry.id} value={entry.id}>
                          {entry.name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                )}
              />
            </Field>
          </div>
          <div className="settings-field">
            <Text as="label" htmlFor="preset-model-id" size="2" weight="medium">
              模型 ID
            </Text>
            <div className="model-catalog">
              <TextField.Root
                id="preset-model-id"
                aria-describedby="preset-model-help"
                {...form.register("model")}
              />
              <Button
                type="button"
                variant="soft"
                loading={discover.isPending}
                disabled={!connection || save.pending || test.isPending}
                onClick={() =>
                  connection &&
                  discover.mutate({
                    id: connection.id,
                    name: connection.name,
                    base_url: connection.base_url,
                  })
                }
              >
                获取模型列表
              </Button>
            </div>
            <Text id="preset-model-help" size="1" color="gray">
              可手动填写模型 ID。
            </Text>
            {errors.model && (
              <Text size="1" color="red" role="alert">
                {errors.model.message}
              </Text>
            )}
          </div>
          <ModelError error={discover.error} />
          {discover.data && models.length === 0 && (
            <Text size="2" role="status">
              连接没有返回模型列表，可手动填写。
            </Text>
          )}
          {models.length > 0 && (
            <Field label="从连接中选择模型">
              <Select.Root
                value=""
                disabled={busy}
                onValueChange={(id) => {
                  form.setValue("model", id, { shouldDirty: true, shouldValidate: true });
                  test.reset();
                }}
              >
                <Select.Trigger placeholder={`选择模型（${models.length} 个）`} />
                <Select.Content position="popper">
                  {models.map((id) => (
                    <Select.Item value={id} key={id}>
                      {id}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </Field>
          )}
          <div className="settings-grid">
            <Field label="推理强度" hint="可用档位取决于所选模型。">
              <Controller
                name="thinking"
                control={form.control}
                render={({ field }) => (
                  <Select.Root
                    value={field.value}
                    disabled={busy}
                    onValueChange={(value) => {
                      field.onChange(value);
                      test.reset();
                    }}
                  >
                    <Select.Trigger />
                    <Select.Content>
                      {Object.entries(thinkingOptions).map(([value, label]) => (
                        <Select.Item key={value} value={value}>
                          {label}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                )}
              />
            </Field>
            <Field
              label="温度"
              hint="留空使用服务商默认值。部分推理模型不支持此参数。"
              error={errors.temperature?.message}
            >
              <TextField.Root
                type="number"
                step="any"
                min="0"
                max="2"
                {...form.register("temperature", {
                  setValueAs: (value: string) => (value === "" ? null : Number(value)),
                })}
              />
            </Field>
            <Field label="最大输出 Token" error={errors.max_tokens?.message}>
              <TextField.Root
                type="number"
                min="1"
                step="1"
                {...form.register("max_tokens", { valueAsNumber: true })}
              />
            </Field>
            <Field label="请求超时（秒）" error={errors.timeout?.message}>
              <TextField.Root
                type="number"
                min="0.01"
                step="any"
                {...form.register("timeout", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <ModelError error={test.error} />
          {test.data?.ok && (
            <Text color="green" size="2" role="status">
              模型生成成功
            </Text>
          )}
        </fieldset>
        <SaveFooter
          {...save}
          pending={save.pending}
          dirty={isDirty && !discover.isPending && !test.isPending}
          onReload={save.reload}
          extraActions={
            <>
              <Button
                type="button"
                variant="soft"
                loading={test.isPending}
                disabled={save.pending || discover.isPending}
                onClick={() => void form.handleSubmit(testing)()}
              >
                测试生成
              </Button>
              <Button type="button" variant="ghost" color="gray" disabled={busy} onClick={close}>
                取消
              </Button>
            </>
          }
        />
      </form>
    </ModelDialog>
  );
}
