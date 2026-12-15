import { keys } from "@/api/query-keys";
import { zodResolver } from "@hookform/resolvers/zod";
import { Heading } from "@radix-ui/themes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { settingsApi, type Settings } from "@/api/client";
import { useSectionRevision } from "./use-section-revision";
import { Field } from "@/components/form-fields";
import { SaveFooter } from "./save-footer";
import { useModelSave } from "./model-settings";

import { RecordOptionFields } from "./record-option-fields";
import {
  recordOptions,
  recordValues,
  recordsSchema,
  type RecordFormValues,
} from "./record-options";

export function RecordConfidenceSection({ settings }: { settings: Settings }) {
  const values = (current: Settings) => ({
    confidence_threshold: current.model.confidence_threshold,
  });
  const form = useForm({ defaultValues: values(settings) });
  const dirty = form.formState.isDirty;
  const save = useModelSave(settings, dirty, (next) => form.reset(values(next)));
  return (
    <section className="settings-section" aria-labelledby="settings-confidence-title">
      <Heading as="h2" id="settings-confidence-title" size="4">
        识别与待处理
      </Heading>
      <form onSubmit={form.handleSubmit((fields) => save.submit({ ...settings.model, ...fields }))}>
        <Field className="settings-field" label="识别置信度阈值" hint="低于阈值的记录进入待处理。">
          <Controller
            name="confidence_threshold"
            control={form.control}
            render={({ field }) => (
              <span className="settings-confidence">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  aria-label="识别置信度阈值"
                  aria-valuetext={Math.round(field.value * 100) + "%"}
                  disabled={save.pending}
                  {...field}
                  onChange={(event) => field.onChange(event.currentTarget.valueAsNumber)}
                />
                <span>{Math.round(field.value * 100)}%</span>
              </span>
            )}
          />
        </Field>
        <SaveFooter {...save} dirty={dirty} onReload={save.reload} />
      </form>
    </section>
  );
}

export function RecordsSection({ settings }: { settings: Settings }) {
  const queryClient = useQueryClient();
  const form = useForm<RecordFormValues>({
    resolver: zodResolver(recordsSchema),
    defaultValues: recordValues(settings),
  });
  const signature = JSON.stringify(settings.records);
  const baseline = useSectionRevision(signature, settings.revision, form.formState.isDirty, () =>
    form.reset(recordValues(settings)),
  );
  const mutation = useMutation({
    mutationFn: settingsApi.records,
    onSuccess: (next) => {
      baseline.accept(JSON.stringify(next.records), next.revision);
      form.reset(recordValues(next));
      queryClient.setQueryData(keys.settings, next);
    },
  });
  return (
    <section className="settings-section" aria-labelledby="settings-records-title">
      <Heading as="h2" id="settings-records-title" size="4">
        记录选项
      </Heading>
      <form
        onSubmit={form.handleSubmit((values) =>
          mutation.mutate({
            revision: baseline.revision(),
            records: recordOptions(values),
          }),
        )}
      >
        <fieldset disabled={mutation.isPending} className="settings-fields">
          <RecordOptionFields form={form} />
        </fieldset>
        <SaveFooter
          pending={mutation.isPending}
          dirty={form.formState.isDirty}
          error={mutation.error}
          saved={mutation.isSuccess}
          onReload={async () => {
            const next = await settingsApi.get();
            baseline.accept(JSON.stringify(next.records), next.revision);
            form.reset(recordValues(next));
            mutation.reset();
            queryClient.setQueryData(keys.settings, next);
          }}
        />
      </form>
    </section>
  );
}
