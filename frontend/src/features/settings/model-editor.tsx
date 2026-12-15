import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, Button, Select, Text, TextField } from "@radix-ui/themes";
import { useMutation } from "@tanstack/react-query";
import { useRef } from "react";
import { Controller, useForm, type FieldErrors } from "react-hook-form";
import { z } from "zod";
import { settingsApi, type Settings } from "@/api/client";
import { Field } from "@/components/form-fields";
import { ModelPicker } from "./model-picker";
import { SaveFooter } from "./save-footer";
import { ModelDialog, ModelError } from "./model-controls";
import { type ModelPreset, thinkingOptions, useModelSave } from "./model-settings";

const presetSchema = z.object({
  connection_id: z.string().min(1, "请选择连接"),
  model: z.string().trim().min(1, "请输入模型 ID"),
  thinking: z.enum(["default", "none", "minimal", "low", "medium", "high", "xhigh"]),
  max_tokens: z.number().int("请输入整数").positive("请输入正数").nullable(),
  timeout: z.number().positive("请输入正数"),
});

type PresetValues = z.infer<typeof presetSchema>;

function presetValues(connectionId: string, item?: ModelPreset): PresetValues {
  return {
    connection_id: item?.connection_id ?? connectionId,
    model: item?.model ?? "",
    thinking: item?.thinking ?? "default",
    max_tokens: item?.max_tokens ?? null,
    timeout: item?.timeout ?? 120,
  };
}

export function ModelEditor({
  id,
  item,
  connectionId,
  settings,
  close,
}: {
  id: string;
  item?: ModelPreset;
  connectionId: string;
  settings: Settings;
  close: () => void;
}) {
  const { model } = settings;
  const form = useForm<PresetValues>({
    defaultValues: presetValues(connectionId, item),
    resolver: zodResolver(presetSchema),
  });
  const { isDirty, errors } = form.formState;
  const advanced = useRef<HTMLDetailsElement>(null);
  function showErrors(errors: FieldErrors<PresetValues>) {
    if (advanced.current && (errors.timeout || errors.max_tokens)) advanced.current.open = true;
  }
  const save = useModelSave(
    settings,
    isDirty,
    (next) =>
      form.reset(
        presetValues(
          connectionId,
          next.model.presets.find((preset) => preset.id === id),
        ),
      ),
    close,
  );
  const test = useMutation({ mutationFn: settingsApi.testModel });
  const busy = save.pending || test.isPending;
  const selectedConnectionId = form.watch("connection_id");
  const connection = model.connections.find((entry) => entry.id === selectedConnectionId);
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
      title={item ? "编辑模型" : "添加模型"}
      description="测试生成会向所选模型发送一条简短请求。"
      busy={busy}
      dirty={isDirty}
      onClose={close}
    >
      <form
        noValidate
        onSubmit={form.handleSubmit(submit, showErrors)}
        onChange={() => test.reset()}
      >
        <fieldset disabled={busy} className="settings-fields">
          <Field className="settings-field" label="连接" error={errors.connection_id?.message}>
            <Controller
              name="connection_id"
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
          <Controller
            name="model"
            control={form.control}
            render={({ field, fieldState }) => (
              <ModelPicker
                key={connection?.id}
                connection={connection}
                value={field.value}
                inputRef={field.ref}
                error={fieldState.error?.message}
                onChange={(id) => {
                  field.onChange(id);
                  test.reset();
                }}
              />
            )}
          />
          <Field className="settings-field" label="推理强度">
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
          <details ref={advanced} className="model-advanced">
            <summary>高级参数</summary>
            <div className="settings-grid">
              <Field
                className="settings-field"
                label="最大输出 Token"
                error={errors.max_tokens?.message}
              >
                <TextField.Root
                  type="number"
                  min="1"
                  step="1"
                  placeholder="服务商默认"
                  {...form.register("max_tokens", {
                    setValueAs: (value: string) =>
                      value === "" || value == null ? null : Number(value),
                  })}
                />
              </Field>
              <Field
                className="settings-field"
                label="请求超时（秒）"
                error={errors.timeout?.message}
              >
                <TextField.Root
                  type="number"
                  min="0.01"
                  step="any"
                  {...form.register("timeout", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </details>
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
          dirty={isDirty}
          busy={busy}
          onReload={save.reload}
          extraActions={
            <>
              <Button
                type="button"
                variant="soft"
                loading={test.isPending}
                disabled={save.pending}
                onClick={() => void form.handleSubmit(testing, showErrors)()}
              >
                测试生成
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
