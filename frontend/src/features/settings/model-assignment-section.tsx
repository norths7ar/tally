import { Heading, Select, Text, TextField } from "@radix-ui/themes";
import { Controller, useForm } from "react-hook-form";
import { type Settings } from "@/api/client";
import { Field, SaveFooter } from "./fields";
import { taskGroups, useModelSave } from "./model-settings";

const INHERIT = "__inherit__";

function values(settings: Settings) {
  const { default_preset_id, assignments, confidence_threshold } = settings.model;
  return {
    default_preset_id,
    assignments: Object.fromEntries(
      taskGroups.flatMap(({ tasks }) =>
        tasks.map(([task]) => [task, assignments[task] ?? INHERIT]),
      ),
    ),
    confidence_threshold,
  };
}

export function ModelAssignmentSection({ settings }: { settings: Settings }) {
  const form = useForm({ defaultValues: values(settings) });
  const dirty = form.formState.isDirty;
  const save = useModelSave(settings, dirty, (next) => form.reset(values(next)));
  const { presets } = settings.model;
  const options = presets.map((preset) => (
    <Select.Item key={preset.id} value={preset.id}>
      {preset.name}
    </Select.Item>
  ));
  const defaultId = form.watch("default_preset_id");
  const matcherId = form.watch("assignments.job_matcher");
  const presetName = (id: string) => presets.find((preset) => preset.id === id)?.name ?? "";

  return (
    <section className="settings-section" aria-labelledby="settings-assignments-title">
      <Heading as="h2" id="settings-assignments-title" size="4">
        任务分配
      </Heading>
      <form
        onSubmit={form.handleSubmit(({ assignments, ...values }) =>
          save.submit({
            ...settings.model,
            ...values,
            assignments: Object.fromEntries(
              Object.entries(assignments).filter(([, value]) => value !== INHERIT),
            ),
          }),
        )}
      >
        <fieldset disabled={save.pending} className="settings-fields">
          <Field label="全局默认配置">
            <Controller
              name="default_preset_id"
              control={form.control}
              render={({ field }) => (
                <Select.Root
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={save.pending}
                >
                  <Select.Trigger />
                  <Select.Content>{options}</Select.Content>
                </Select.Root>
              )}
            />
          </Field>
          {taskGroups.map(({ label, tasks }) => (
            <div key={label} className="model-task-group">
              <Heading as="h3" size="3">
                {label}
              </Heading>
              {tasks.map(([task, title]) => {
                const isFollowup = task === "job_followup";
                const inheritedId = isFollowup && matcherId !== INHERIT ? matcherId : defaultId;
                return (
                  <label className="model-task-row" key={task}>
                    <Text size="2">{title}</Text>
                    <Controller
                      name={`assignments.${task}`}
                      control={form.control}
                      render={({ field }) => (
                        <Select.Root
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={save.pending}
                        >
                          <Select.Trigger />
                          <Select.Content>
                            <Select.Item value={INHERIT}>
                              {isFollowup ? "跟随岗位匹配" : "跟随默认"}（{presetName(inheritedId)}
                              ）
                            </Select.Item>
                            {options}
                          </Select.Content>
                        </Select.Root>
                      )}
                    />
                  </label>
                );
              })}
            </div>
          ))}
          <Field label="识别置信度阈值" hint="低于阈值的记录进入待处理。">
            <TextField.Root
              type="number"
              min="0"
              max="1"
              step="any"
              required
              {...form.register("confidence_threshold", { valueAsNumber: true })}
            />
          </Field>
        </fieldset>
        <SaveFooter {...save} dirty={dirty} onReload={save.reload} />
      </form>
    </section>
  );
}
