import { Button, Flex, Heading, IconButton, Select, Text } from "@radix-ui/themes";
import { ChevronRight, Plus, X } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type Settings } from "@/api/client";
import { SaveFooter } from "./save-footer";
import { modelLabel, taskGroups, useModelSave } from "./model-settings";

const tasks = taskGroups.flatMap(({ tasks }) => [...tasks]);
type Task = (typeof tasks)[number][0];

function values(settings: Settings) {
  const { default_preset_id, assignments } = settings.model;
  return {
    default_preset_id,
    assignments: Object.fromEntries(tasks.map(([task]) => [task, assignments[task] ?? ""])),
  };
}

export function ModelAssignmentSection({ settings }: { settings: Settings }) {
  const form = useForm({ defaultValues: values(settings) });
  const dirty = form.formState.isDirty;
  const save = useModelSave(settings, dirty, (next) => form.reset(values(next)));
  const [chooser, setChooser] = useState<{ task?: Task; model?: string }>();
  const assignments = form.watch("assignments");
  const defaultId = form.watch("default_preset_id");
  const available = tasks.some(([task]) => !assignments[task]);

  const select = (label: string, value: string, onChange: (value: string) => void) => (
    <Select.Root value={value} onValueChange={onChange} disabled={save.pending}>
      <Select.Trigger aria-label={label} placeholder="选择模型" />
      <Select.Content position="popper">
        {settings.model.connections.map((connection) => {
          const presets = settings.model.presets.filter(
            (item) => item.connection_id === connection.id,
          );
          return (
            presets.length > 0 && (
              <Select.Group key={connection.id}>
                <Select.Label>{connection.name}</Select.Label>
                {presets.map((preset) => (
                  <Select.Item key={preset.id} value={preset.id}>
                    {modelLabel(settings.model, preset)}
                  </Select.Item>
                ))}
              </Select.Group>
            )
          );
        })}
      </Select.Content>
    </Select.Root>
  );

  return (
    <section aria-labelledby="settings-assignments-title" className="model-section">
      <Heading as="h2" id="settings-assignments-title" size="4">
        模型分配
      </Heading>
      <form
        className="settings-section model-assignment"
        onSubmit={form.handleSubmit(({ assignments, default_preset_id }) =>
          save.submit({
            ...settings.model,
            default_preset_id,
            assignments: Object.fromEntries(
              Object.entries(assignments).filter(([, value]) => value),
            ),
          }),
        )}
      >
        <div className="model-default-row">
          <div>
            <Text as="div" size="3" weight="bold">
              全局默认
            </Text>
            <Text as="div" size="2" color="gray">
              未指定专属模型的任务使用此模型
            </Text>
          </div>
          {select("全局默认", defaultId, (id) =>
            form.setValue("default_preset_id", id, { shouldDirty: true }),
          )}
        </div>
        <div className="model-exceptions">
          <Flex align="center" justify="between" gap="3">
            <Heading as="h3" size="2">
              任务专属模型
            </Heading>
            {available && !chooser && (
              <Button
                type="button"
                variant="ghost"
                size="2"
                disabled={save.pending}
                onClick={() => setChooser({})}
              >
                <Plus size={15} /> 添加例外
              </Button>
            )}
          </Flex>
          {tasks.map(
            ([task, title]) =>
              assignments[task] && (
                <div className="model-task-row" key={task}>
                  <Text weight="medium" size="2">
                    {title}
                  </Text>
                  <div className="model-task-control">
                    {select(title, assignments[task], (id) =>
                      form.setValue(`assignments.${task}`, id, { shouldDirty: true }),
                    )}
                    <IconButton
                      type="button"
                      size="2"
                      variant="ghost"
                      color="gray"
                      aria-label={`移除${title}的专属模型`}
                      disabled={save.pending}
                      onClick={() =>
                        form.setValue(`assignments.${task}`, "", { shouldDirty: true })
                      }
                    >
                      <X size={16} />
                    </IconButton>
                  </div>
                </div>
              ),
          )}
          {!chooser && !Object.values(assignments).some(Boolean) && (
            <Text size="2" color="gray">
              所有任务使用全局默认
            </Text>
          )}
          {chooser && (
            <div className="model-exception-chooser">
              <Flex align="center" justify="between" gap="3">
                <Heading as="h4" size="2">
                  {chooser.task ? "指定模型" : "选择任务"}
                </Heading>
                <IconButton
                  type="button"
                  size="2"
                  color="gray"
                  variant="ghost"
                  aria-label="关闭任务选择"
                  onClick={() => setChooser(undefined)}
                >
                  <X size={16} />
                </IconButton>
              </Flex>
              {chooser.task ? (
                <>
                  <div className="model-default-row model-exception-model">
                    <div>
                      <Text as="div" size="2" weight="medium">
                        {tasks.find(([task]) => task === chooser.task)?.[1]}
                      </Text>
                      <Text as="div" size="2" color="gray">
                        {tasks.find(([task]) => task === chooser.task)?.[2]}
                      </Text>
                    </div>
                    {select("专属模型", chooser.model ?? "", (model) =>
                      setChooser({ ...chooser, model }),
                    )}
                  </div>
                  <Flex justify="end" gap="3">
                    <Button type="button" variant="ghost" onClick={() => setChooser({})}>
                      返回任务列表
                    </Button>
                    <Button
                      type="button"
                      disabled={!chooser.model || save.pending}
                      onClick={() => {
                        if (!chooser.task || !chooser.model) return;
                        form.setValue(`assignments.${chooser.task}`, chooser.model, {
                          shouldDirty: true,
                        });
                        setChooser(undefined);
                      }}
                    >
                      添加例外
                    </Button>
                  </Flex>
                </>
              ) : (
                <div className="model-exception-stages">
                  {taskGroups.map(({ label, tasks }) => {
                    const remaining = tasks.filter(([task]) => !assignments[task]);
                    return (
                      remaining.length > 0 && (
                        <div key={label} className="model-exception-stage">
                          <Heading as="h5" size="1">
                            {label}
                          </Heading>
                          {remaining.map(([task, title, detail]) => (
                            <button key={task} type="button" onClick={() => setChooser({ task })}>
                              <span>
                                <b>{title}</b>
                                <small>{detail}</small>
                              </span>
                              <ChevronRight size={16} />
                            </button>
                          ))}
                        </div>
                      )
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <SaveFooter {...save} dirty={dirty} onReload={save.reload} />
      </form>
    </section>
  );
}
