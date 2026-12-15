import { jobKeys } from "./job-keys";
import { Field } from "@/components/form-fields";
import { Button, Checkbox, Flex, Select, Text, TextArea, TextField } from "@radix-ui/themes";
import { useState, type Dispatch, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";
import { jobsApi } from "@/api/jobs";
import { DateInput } from "@/components/ui/date-input";
import { JobError } from "./job-fields";
import { JobWorkspace } from "./job-workspace";
import { DEFAULT_PLATFORM, type ComposeDraft } from "./job-options";
import type { useJobEvaluation } from "./use-job-evaluation";
const otherPlatform = "other";
export function JobCompose({
  draft,
  setDraft,
  onOpenProfile,
  submission,
}: {
  draft: ComposeDraft;
  setDraft: Dispatch<SetStateAction<ComposeDraft>>;
  onOpenProfile: () => void;
  submission: ReturnType<typeof useJobEvaluation>["submission"];
}) {
  const { phase, submitted, busy } = submission;
  const [showExtras, setShowExtras] = useState(false);
  const profileQuery = useQuery({ queryKey: jobKeys.profile, queryFn: jobsApi.profile });
  const actualPlatform =
    draft.platform === otherPlatform ? draft.customPlatform.trim() : draft.platform;
  const greeting = draft.greetingOverride ?? draft.platform === DEFAULT_PLATFORM;
  const missingResume = profileQuery.isSuccess && !profileQuery.data.resume_text.trim();

  return (
    <JobWorkspace
      left={{
        title: "JD 原文",
        content: (
          <form
            className="jobs-fields jobs-compose"
            onSubmit={(event) => {
              event.preventDefault();
              if (busy || !draft.rawJd.trim() || !actualPlatform) return;
              submission.submit({
                raw_jd: draft.rawJd,
                date: draft.date,
                platform: actualPlatform,
                contact: draft.contact,
                salary: draft.salary,
                notes: draft.notes,
                greeting_enabled: greeting,
              });
            }}
          >
            <fieldset className="jobs-fields" disabled={busy || submitted}>
              <TextArea
                autoFocus
                aria-label="JD 原文"
                className="jobs-jd-editor"
                required
                rows={4}
                placeholder="粘贴完整的职位描述…"
                value={draft.rawJd}
                onChange={(event) => {
                  const value = event.target.value;
                  setDraft((current) => ({ ...current, rawJd: value }));
                }}
              />
              <div className="jobs-eval-row">
                <Select.Root
                  value={draft.platform}
                  onValueChange={(next) =>
                    setDraft((current) => ({
                      ...current,
                      platform: next,
                      greetingOverride: null,
                    }))
                  }
                >
                  <Select.Trigger variant="ghost" aria-label="招聘平台" />
                  <Select.Content>
                    <Select.Item value={DEFAULT_PLATFORM}>{DEFAULT_PLATFORM}</Select.Item>
                    <Select.Item value="智联招聘">智联招聘</Select.Item>
                    <Select.Item value={otherPlatform}>其他</Select.Item>
                  </Select.Content>
                </Select.Root>
                {draft.platform === otherPlatform && (
                  <Field className="jobs-field" label="平台名称">
                    <TextField.Root
                      required
                      placeholder="例如：猎聘"
                      value={draft.customPlatform}
                      onChange={(event) => {
                        const value = event.target.value;
                        setDraft((current) => ({ ...current, customPlatform: value }));
                      }}
                    />
                  </Field>
                )}
                <label className="jobs-checkbox jobs-eval-greeting">
                  <Checkbox
                    checked={greeting}
                    onCheckedChange={(checked) =>
                      setDraft((current) => ({
                        ...current,
                        greetingOverride: checked === true,
                      }))
                    }
                  />
                  生成开场白
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  aria-expanded={showExtras}
                  onClick={() => setShowExtras(!showExtras)}
                >
                  补充信息{" "}
                  <span className="jobs-caret" aria-hidden>
                    ⌄
                  </span>
                </Button>
              </div>
              <div className="jobs-fields-grid jobs-extra" hidden={!showExtras}>
                <Field className="jobs-field" label="日期">
                  <DateInput
                    required
                    onInvalid={() => setShowExtras(true)}
                    value={draft.date}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDraft((current) => ({ ...current, date: value }));
                    }}
                  />
                </Field>
                <Field className="jobs-field" label="联系人">
                  <TextField.Root
                    value={draft.contact}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDraft((current) => ({ ...current, contact: value }));
                    }}
                  />
                </Field>
                <Field className="jobs-field" label="薪资">
                  <TextField.Root
                    placeholder="留空则从原文提取"
                    value={draft.salary}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDraft((current) => ({ ...current, salary: value }));
                    }}
                  />
                </Field>
                <Field className="jobs-field" label="备注">
                  <TextArea
                    rows={2}
                    value={draft.notes}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDraft((current) => ({ ...current, notes: value }));
                    }}
                  />
                </Field>
              </div>
            </fieldset>
            {missingResume && (
              <Flex align="center" gap="2" wrap="wrap">
                <Text size="2" color="amber">
                  尚未保存简历正文，请先完善求职资料后再做匹配分析。
                </Text>
                <Button type="button" size="1" variant="soft" onClick={onOpenProfile}>
                  去填写求职资料
                </Button>
              </Flex>
            )}

            <JobError error={submission.error} />

            <Flex align="center" justify="between" gap="3" wrap="wrap">
              <Flex gap="2" wrap="wrap" ml="auto">
                {submitted && !busy && (
                  <Button
                    type="button"
                    variant="soft"
                    onClick={() => {
                      submission.edit();
                    }}
                  >
                    修改原文
                  </Button>
                )}
                <Button
                  type="submit"
                  loading={busy}
                  disabled={!draft.rawJd.trim() || !actualPlatform || missingResume}
                >
                  {submitted ? "重试评估" : "开始评估"}
                </Button>
              </Flex>
            </Flex>
          </form>
        ),
      }}
      right={{
        title: "评估结果",
        content: (
          <div className="jobs-eval-empty">
            <Text size="2" color="gray" role="status">
              {phase === "preparing"
                ? "正在检查重复并提取岗位…"
                : phase === "analyzing"
                  ? "正在生成匹配分析…"
                  : "粘贴 JD 后开始评估"}
            </Text>
          </div>
        ),
      }}
    />
  );
}
