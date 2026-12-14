import { zodResolver } from "@hookform/resolvers/zod";
import { Badge, Button, Checkbox, Flex, Heading, Text, TextField } from "@radix-ui/themes";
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
  type ModelConnection,
  useModelDelete,
  useModelSave,
} from "./model-settings";

const connectionSchema = z.object({
  name: z.string().trim().min(1, "请输入连接名称"),
  base_url: z
    .string()
    .trim()
    .url("请输入完整的服务地址")
    .refine((value) => {
      try {
        const { protocol, hostname, username, password, search, hash } = new URL(value);
        return (
          ["http:", "https:"].includes(protocol) &&
          hostname &&
          !username &&
          !password &&
          !search &&
          !hash
        );
      } catch {
        return false;
      }
    }, "请使用不含凭据、查询参数或片段的 HTTP 或 HTTPS 地址")
    .transform((value) => value.replace(/\/+$/, "")),
  api_key: z.string().trim(),
  clear_key: z.boolean(),
});

type ConnectionValues = z.infer<typeof connectionSchema>;

export function ModelConnectionsSection({ settings }: { settings: Settings }) {
  const [editor, setEditor] = useState<{ id: string; item?: ModelConnection }>();
  const remove = useModelDelete(settings);
  const { model } = settings;

  return (
    <section className="settings-section" aria-labelledby="settings-connections-title">
      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <Heading as="h2" id="settings-connections-title" size="4">
          模型连接
        </Heading>
        <Button size="2" onClick={() => setEditor({ id: createModelId() })}>
          <Plus size={16} /> 添加连接
        </Button>
      </Flex>
      <Text size="2" color="gray">
        添加兼容 OpenAI Responses 的服务地址，支持直连和本地网关。
      </Text>
      <ModelError error={remove.error} />
      <ul className="model-settings-list">
        {model.connections.map((item) => {
          const referenced = model.presets.filter((preset) => preset.connection_id === item.id);
          return (
            <ModelEntry
              key={item.id}
              name={item.name}
              detail={item.base_url}
              blocked={referenced.length ? `被 ${referenced.length} 个模型配置使用` : undefined}
              pending={remove.isPending}
              onEdit={() => setEditor({ id: item.id, item })}
              onDelete={() =>
                remove.mutate({
                  ...model,
                  connections: model.connections.filter((connection) => connection.id !== item.id),
                })
              }
            >
              <Badge color="gray">{item.api_key_configured ? "已保存密钥" : "无密钥"}</Badge>
            </ModelEntry>
          );
        })}
      </ul>
      {editor && (
        <ConnectionEditor
          key={editor.id}
          {...editor}
          settings={settings}
          close={() => setEditor(undefined)}
        />
      )}
    </section>
  );
}

function connectionValues(item?: ModelConnection): ConnectionValues {
  return { name: item?.name ?? "", base_url: item?.base_url ?? "", api_key: "", clear_key: false };
}

function ConnectionEditor({
  id,
  item,
  settings,
  close,
}: {
  id: string;
  item?: ModelConnection;
  settings: Settings;
  close: () => void;
}) {
  const form = useForm<ConnectionValues>({
    defaultValues: connectionValues(item),
    resolver: zodResolver(connectionSchema),
  });
  const { isDirty, errors } = form.formState;
  const save = useModelSave(
    settings,
    isDirty,
    (next) =>
      form.reset(
        connectionValues(next.model.connections.find((connection) => connection.id === id)),
      ),
    close,
  );
  const current = settings.model.connections.find((connection) => connection.id === id);
  const clearKey = form.watch("clear_key");
  const discover = useMutation({ mutationFn: settingsApi.discoverModels, gcTime: 0 });
  const busy = save.pending || discover.isPending;
  const submit = (values: ConnectionValues, testing: boolean) => {
    const addressChanged = current != null && current.base_url !== values.base_url;
    const key = values.clear_key ? "" : values.api_key || undefined;
    if (addressChanged && current.api_key_configured && key === undefined) {
      form.setError("api_key", { message: "更改地址时请重新输入密钥，或选择不使用密钥。" });
      return;
    }
    const apiKey = key ?? (addressChanged ? "" : undefined);
    const connection = { id, name: values.name, base_url: values.base_url };
    if (testing) {
      discover.mutate({ ...connection, api_key: apiKey });
      return;
    }
    const { model } = settings;
    const updated = {
      ...connection,
      api_key_configured: Boolean(apiKey ?? current?.api_key_configured),
    };
    save.submit(
      {
        ...model,
        connections: current
          ? model.connections.map((entry) => (entry.id === id ? updated : entry))
          : [...model.connections, updated],
      },
      apiKey === undefined ? undefined : { [id]: apiKey },
    );
  };

  return (
    <ModelDialog
      title={item ? "编辑模型连接" : "添加模型连接"}
      description="填写服务地址和认证方式。测试连接会尝试读取模型列表。"
      busy={busy}
      onClose={close}
    >
      <form
        onSubmit={form.handleSubmit((values) => submit(values, false))}
        onChange={() => discover.reset()}
      >
        <fieldset disabled={busy} className="settings-fields">
          <Field label="连接名称" error={errors.name?.message}>
            <TextField.Root {...form.register("name")} placeholder="例如：DeepSeek 或 Ferry" />
          </Field>
          <Field label="服务地址" error={errors.base_url?.message}>
            <TextField.Root
              {...form.register("base_url")}
              placeholder="https://api.example.com/v1"
            />
          </Field>
          <Field label="API Key" error={errors.api_key?.message} hint="本机回环地址可不使用密钥。">
            <TextField.Root
              {...form.register("api_key")}
              type="password"
              autoComplete="new-password"
              disabled={clearKey}
              placeholder={current?.api_key_configured ? "已保存，留空保留" : "输入 API Key"}
            />
          </Field>
          {current?.api_key_configured && (
            <Controller
              name="clear_key"
              control={form.control}
              render={({ field }) => (
                <Text as="label" size="2" className="settings-checkbox">
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(value) => {
                      field.onChange(value === true);
                      discover.reset();
                    }}
                  />
                  不使用密钥
                </Text>
              )}
            />
          )}
          <ModelError error={discover.error} />
          {discover.data && (
            <Text size="2" color="green" role="status">
              连接成功 · 找到 {discover.data.models.length} 个模型
            </Text>
          )}
        </fieldset>
        <SaveFooter
          {...save}
          pending={save.pending}
          dirty={isDirty && !discover.isPending}
          onReload={save.reload}
          extraActions={
            <>
              <Button
                type="button"
                variant="soft"
                loading={discover.isPending}
                disabled={save.pending}
                onClick={() => void form.handleSubmit((values) => submit(values, true))()}
              >
                测试连接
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
