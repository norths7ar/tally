import { Field } from "@/components/form-fields";
import { Badge, Button, Checkbox, Flex, Text, TextArea, TextField } from "@radix-ui/themes";
import { useState, useEffect } from "react";
import type { EncounterInput, IntakeSave, JobIntake } from "@/api/jobs";
import { DateInput } from "@/components/ui/date-input";
import { JobError, JobMatchBadge } from "./job-fields";
import { EMPTY_JOB, jobStatusColor } from "./job-options";
export function IntakeReview({
  intake,
  busy,
  retrying,
  saving,
  error,
  onSave,
  onDirty,
  onRetry,
}: {
  intake: JobIntake;
  busy: boolean;
  retrying: boolean;
  saving: boolean;
  error: Error | null;
  onSave: (entry: IntakeSave) => void;
  onDirty: (dirty: boolean) => void;
  onRetry: () => void;
}) {
  const initialFields = intake.fields ?? EMPTY_JOB;
  const initial = {
    ...initialFields,
    salary: intake.encounter.salary || initialFields.salary,
    notes: intake.encounter.notes || initialFields.notes,
  };
  const [fields, setFields] = useState(initial);
  const {
    role,
    company,
    city,
    salary,
    notes,
    is_headhunter: isHeadhunter,
    headhunter_agency: agency,
  } = fields;
  const [encounter, setEncounter] = useState<EncounterInput>(intake.encounter);
  const changed =
    JSON.stringify(fields) !== JSON.stringify(initial) ||
    JSON.stringify(encounter) !== JSON.stringify(intake.encounter);
  useEffect(() => {
    onDirty(changed);
    return () => onDirty(false);
  }, [changed, onDirty]);
  const [showNew, setShowNew] = useState(intake.candidates.length === 0);

  const pending = intake.status === "pending";
  const setEncounterField = <K extends keyof EncounterInput>(key: K, value: EncounterInput[K]) =>
    setEncounter((current) => ({ ...current, [key]: value }));

  return (
    <div className="jobs-fields">
      {intake.error && <JobError error={intake.error} />}
      {(intake.status === "failed" || pending) && (
        <Flex align="center" gap="2" wrap="wrap">
          <Button variant="soft" loading={retrying} disabled={busy} onClick={onRetry}>
            {pending ? "刷新进度或重试" : "重试提取"}
          </Button>
          {!pending && (
            <Text size="2" color="gray">
              也可直接手动补全岗位字段后分析。
            </Text>
          )}
        </Flex>
      )}

      {!!intake.candidates.length && (
        <div className="jobs-fields">
          <Text size="2" weight="medium">
            {intake.match_source === "text" ? "发现高度相似的 JD 原文" : "发现可能相同的历史岗位"}
          </Text>
          {intake.candidates.map((candidate) => (
            <section className="jobs-candidate" key={candidate.id}>
              <Flex gap="2" align="center" wrap="wrap">
                <Text weight="medium">{candidate.role}</Text>
                <Badge color={jobStatusColor(candidate.status)}>{candidate.status}</Badge>
                <JobMatchBadge analysis={candidate.latest_analysis} />
              </Flex>
              <Text as="p" size="2" color="gray">
                {[
                  candidate.company || "实际招聘公司未确认",
                  candidate.city,
                  candidate.salary,
                  `${candidate.encounter_count} 次遇见`,
                  candidate.latest_encounter_date,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
              {candidate.latest_analysis?.verdict && (
                <Text as="p" size="2">
                  {candidate.latest_analysis.verdict}
                </Text>
              )}
              <Flex wrap="wrap" gap="2">
                <Button
                  size="2"
                  variant="soft"
                  disabled={busy || pending || !encounter.date || !candidate.latest_analysis}
                  onClick={() =>
                    onSave({ decision: "merge_reuse", job_id: candidate.id, encounter })
                  }
                >
                  合并并复用分析
                </Button>
                <Button
                  size="2"
                  variant="outline"
                  disabled={busy || pending || !encounter.date}
                  onClick={() =>
                    onSave({ decision: "merge_analyze", job_id: candidate.id, encounter })
                  }
                >
                  合并并重新分析
                </Button>
              </Flex>
            </section>
          ))}
          {!showNew && (
            <details className="jobs-disclosure">
              <summary>补充这次遇见的记录</summary>
              <div className="jobs-fields">
                <fieldset className="jobs-fields" disabled={busy || pending}>
                  <div className="jobs-fields-grid">
                    <Field className="jobs-field" label="日期">
                      <DateInput
                        value={encounter.date}
                        onChange={(event) => setEncounterField("date", event.target.value)}
                      />
                    </Field>
                    <Field className="jobs-field" label="联系人">
                      <TextField.Root
                        value={encounter.contact ?? ""}
                        onChange={(event) => setEncounterField("contact", event.target.value)}
                      />
                    </Field>
                    <Field className="jobs-field" label="薪资">
                      <TextField.Root
                        value={encounter.salary ?? ""}
                        onChange={(event) => setEncounterField("salary", event.target.value)}
                      />
                    </Field>
                  </div>
                  <Field className="jobs-field" label="备注">
                    <TextArea
                      rows={2}
                      value={encounter.notes ?? ""}
                      onChange={(event) => setEncounterField("notes", event.target.value)}
                    />
                  </Field>
                </fieldset>
              </div>
            </details>
          )}
        </div>
      )}

      <JobError error={error} />
      {saving && (
        <Text size="2" role="status" color="gray">
          正在保存并生成分析…
        </Text>
      )}

      {!pending &&
        (showNew ? (
          <form
            className="jobs-fields"
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && role.trim() && encounter.date) {
                onSave({
                  decision: "new_analyze",
                  fields: { ...fields, status: "待决定" },
                  encounter: {
                    ...encounter,
                    salary,
                    notes,
                  },
                });
              }
            }}
          >
            {intake.candidates.length > 0 && (
              <Text size="2" weight="medium">
                作为不同岗位新建
              </Text>
            )}
            <fieldset disabled={busy} className="jobs-fields">
              <div className="jobs-fields-grid">
                <Field className="jobs-field" label="职位">
                  <TextField.Root
                    required
                    value={role}
                    onChange={(event) => setFields({ ...fields, role: event.target.value })}
                  />
                </Field>
                <Field className="jobs-field" label="实际招聘公司">
                  <TextField.Root
                    placeholder="猎头未公开时留空"
                    value={company}
                    onChange={(event) => setFields({ ...fields, company: event.target.value })}
                  />
                </Field>
                <Field className="jobs-field" label="城市">
                  <TextField.Root
                    value={city}
                    onChange={(event) => setFields({ ...fields, city: event.target.value })}
                  />
                </Field>
                <Field className="jobs-field" label="薪资">
                  <TextField.Root
                    value={salary}
                    onChange={(event) => setFields({ ...fields, salary: event.target.value })}
                  />
                </Field>
                <Field className="jobs-field" label="日期">
                  <DateInput
                    required
                    value={encounter.date}
                    onChange={(event) => setEncounterField("date", event.target.value)}
                  />
                </Field>
                <Field className="jobs-field" label="联系人">
                  <TextField.Root
                    value={encounter.contact ?? ""}
                    onChange={(event) => setEncounterField("contact", event.target.value)}
                  />
                </Field>
              </div>
              <label className="jobs-checkbox">
                <Checkbox
                  checked={isHeadhunter}
                  onCheckedChange={(checked) =>
                    setFields({ ...fields, is_headhunter: checked === true })
                  }
                />
                由猎头发布
              </label>
              {(isHeadhunter || agency) && (
                <Field className="jobs-field" label="猎头机构（不是招聘公司）">
                  <TextField.Root
                    value={agency}
                    onChange={(event) =>
                      setFields({ ...fields, headhunter_agency: event.target.value })
                    }
                  />
                </Field>
              )}
              <Field className="jobs-field" label="备注">
                <TextArea
                  rows={2}
                  value={notes}
                  onChange={(event) => setFields({ ...fields, notes: event.target.value })}
                />
              </Field>
            </fieldset>
            <Flex justify="end" gap="2" wrap="wrap">
              {intake.candidates.length > 0 && (
                <Button
                  type="button"
                  variant="soft"
                  disabled={busy}
                  onClick={() => setShowNew(false)}
                >
                  返回合并选项
                </Button>
              )}
              <Button
                type="submit"
                loading={saving}
                disabled={busy || !role.trim() || !encounter.date}
              >
                保存并分析
              </Button>
            </Flex>
          </form>
        ) : (
          <Flex justify="end">
            <Button variant="outline" disabled={busy} onClick={() => setShowNew(true)}>
              都不是，作为新岗位新建
            </Button>
          </Flex>
        ))}
    </div>
  );
}
