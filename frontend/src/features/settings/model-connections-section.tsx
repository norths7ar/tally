import { useSettingsEdit } from "./settings-edits";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, Badge, Button, Checkbox, Flex, Heading, Text, TextField } from "@radix-ui/themes";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { settingsApi, type Settings } from "@/api/client";
import { Field } from "@/components/form-fields";
import { SaveFooter } from "./save-footer";
import { ModelDialog, ModelEntry, ModelError } from "./model-controls";
import { ModelEditor } from "./model-editor";
import {
  createModelId,
  modelParameters,
  type ModelConnection,
  type ModelPreset,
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
  const [modelEditor, setModelEditor] = useState<{
    id: string;
    connectionId: string;
    item?: ModelPreset;
  }>();
  const remove = useModelDelete(settings);
  useSettingsEdit(false, remove.isPending);
  const { model } = settings;

  return (
    <section className="model-section" aria-labelledby="settings-connections-title">
      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <Heading as="h2" id="settings-connections-title" size="4">
          连接与模型
        </Heading>
        <Button size="2" onClick={() => setEditor({ id: createModelId() })}>
          <Plus size={16} /> 添加连接
        </Button>
      </Flex>
      <ModelError error={remove.error} />
      <div className="model-connection-list">
        {model.connections.map((item) => {
          const referenced = model.presets.filter((preset) => preset.connection_id === item.id);
          return (
            <div key={item.id} className="settings-section model-connection">
              <ul className="model-settings-list model-connection-header">
                <ModelEntry
                  name={item.name}
                  detail={item.base_url}
                  blocked={referenced.length ? `被 ${referenced.length} 个模型配置使用` : undefined}
                  pending={remove.isPending}
                  actions={
                    <Button
                      type="button"
                      variant="ghost"
                      size="2"
                      disabled={remove.isPending}
                      onClick={() => setModelEditor({ id: createModelId(), connectionId: item.id })}
                      aria-label={`为 ${item.name} 添加模型`}
                    >
                      <Plus size={15} /> 模型
                    </Button>
                  }
                  onEdit={() => setEditor({ id: item.id, item })}
                  onDelete={() =>
                    remove.mutate({
                      ...model,
                      connections: model.connections.filter(
                        (connection) => connection.id !== item.id,
                      ),
                    })
                  }
                >
                  <Badge color="gray">{item.api_key_configured ? "已保存密钥" : "无密钥"}</Badge>
                </ModelEntry>
              </ul>
              {referenced.length > 0 && (
                <ul
                  className="model-settings-list model-connection-models"
                  aria-label={`${item.name} 的模型`}
                >
                  {referenced.map((preset) => {
                    const isDefault = model.default_preset_id === preset.id;
                    const isAssigned = Object.values(model.assignments).includes(preset.id);
                    return (
                      <ModelEntry
                        key={preset.id}
                        name={preset.model}
                        detail={modelParameters(preset)}
                        blocked={
                          isDefault ? "全局默认模型" : isAssigned ? "有任务使用此模型" : undefined
                        }
                        pending={remove.isPending}
                        onEdit={() =>
                          setModelEditor({ id: preset.id, connectionId: item.id, item: preset })
                        }
                        onDelete={() =>
                          remove.mutate({
                            ...model,
                            presets: model.presets.filter((item) => item.id !== preset.id),
                          })
                        }
                      />
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {editor && (
        <ConnectionEditor
          key={editor.id}
          {...editor}
          settings={settings}
          close={() => setEditor(undefined)}
        />
      )}
      {modelEditor && (
        <ModelEditor
          key={modelEditor.id}
          {...modelEditor}
          settings={settings}
          close={() => setModelEditor(undefined)}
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
      dirty={isDirty}
      onClose={close}
    >
      <form
        onSubmit={form.handleSubmit((values) => submit(values, false))}
        onChange={() => discover.reset()}
      >
        <fieldset disabled={busy} className="settings-fields">
          <Field className="settings-field" label="连接名称" error={errors.name?.message}>
            <TextField.Root {...form.register("name")} placeholder="例如：DeepSeek 或 Ferry" />
          </Field>
          <Field className="settings-field" label="服务地址" error={errors.base_url?.message}>
            <TextField.Root
              {...form.register("base_url")}
              placeholder="https://api.example.com/v1"
            />
          </Field>
          <Field
            className="settings-field"
            label="API Key"
            error={errors.api_key?.message}
            hint="本机回环地址可不使用密钥。"
          >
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
          dirty={isDirty}
          busy={busy}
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
              <Dialog.Close>
                <Button type="button" variant="ghost" color="gray" disabled={busy}>
                  取消
                </Button>
              </Dialog.Close>
            </>
          }
        />
      </form>
    </ModelDialog>
  );
}
