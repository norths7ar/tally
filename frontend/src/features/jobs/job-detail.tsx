import { createEditorDismiss } from "@/components/editor-dismiss";
import { Badge, Button, Flex, Heading, Select, Text } from "@radix-ui/themes";
import { useMutation } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { jobsApi, type JobDetail, type JobFields } from "@/api/jobs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { JobAnalysisPanel } from "./job-analysis";
import { JobChat } from "./job-chat";
import { JobCopyButton } from "./job-copy";
import { JobError, JobFieldsEditor } from "./job-fields";
import { editableJob, JOB_STATUSES } from "./job-options";

export function JobDetailPanel({
  job,
  onUpdate,
  currentEvaluation = false,
}: {
  job: JobDetail;
  currentEvaluation?: boolean;
  onUpdate: (value: JobDetail) => void;
}) {
  const [draft, setDraft] = useState<JobFields | null>(null);
  const update = useMutation({
    mutationFn: (value: JobFields) => jobsApi.update(job.id, value),
    onSuccess: (value) => {
      onUpdate(value);
      setDraft(null);
    },
  });
  const switchStatus = useMutation({
    mutationFn: (status: JobFields["status"]) => jobsApi.update(job.id, { status }),
    onSuccess: (value) => {
      onUpdate(value);
    },
  });

  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(editableJob(job));
  const closeEditor = createEditorDismiss(dirty, update.isPending, () => setDraft(null));
  return (
    <section className="jobs-detail" aria-labelledby="jobs-detail-heading">
      <header className="jobs-detail-header">
        <div className="jobs-detail-title">
          <Flex align="center" gap="2" wrap="wrap">
            <Heading as="h2" size="5" id="jobs-detail-heading">
              {job.role}
            </Heading>
            {job.is_headhunter && <Badge color="gray">猎头</Badge>}
          </Flex>
          <Text as="p" color="gray" size="2">
            {[job.company || "实际招聘公司未确认", job.city, job.salary]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {job.headhunter_agency && (
            <Text as="p" size="2" color="gray">
              猎头机构：{job.headhunter_agency}
            </Text>
          )}
        </div>
        {!currentEvaluation && (
          <div className="jobs-detail-actions">
            <Select.Root
              size="2"
              value={job.status}
              disabled={switchStatus.isPending}
              onValueChange={(value) => {
                const status = JOB_STATUSES.find((item) => item === value);
                if (status && status !== job.status) switchStatus.mutate(status);
              }}
            >
              <Select.Trigger aria-label="岗位状态" />
              <Select.Content>
                {JOB_STATUSES.map((status) => (
                  <Select.Item key={status} value={status}>
                    {status}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
            <Flex gap="5" wrap="wrap">
              <Button
                size="2"
                variant="ghost"
                onClick={() => {
                  update.reset();
                  setDraft(editableJob(job));
                }}
              >
                <Pencil size={14} /> 编辑岗位
              </Button>
              <JobCopyButton
                label="复制完整上下文"
                load={async () => (await jobsApi.context(job.id)).text}
              />
            </Flex>
          </div>
        )}
      </header>
      {switchStatus.error && (
        <div className="jobs-detail-error">
          <JobError error={switchStatus.error} />
        </div>
      )}
      <div className="jobs-detail-body">
        <section>
          <JobAnalysisPanel currentEvaluation={currentEvaluation} job={job} onUpdate={onUpdate} />
        </section>
        {!currentEvaluation && (
          <details className="jobs-detail-section">
            <summary>
              原文与记录{" "}
              <Text color="gray" size="2">
                {job.encounter_count}
              </Text>
            </summary>
            <JobOverview job={job} />
          </details>
        )}
        <details className="jobs-detail-section">
          <summary>岗位追问</summary>
          <JobChat job={job} onUpdate={onUpdate} />
        </details>
      </div>
      <Dialog
        open={draft !== null}
        onOpenChange={(next) => {
          if (!next) closeEditor();
        }}
      >
        <DialogContent
          dirty={dirty}
          onSaveBeforeLeave={draft?.role.trim() ? () => update.mutateAsync(draft) : undefined}
          busy={update.isPending}
          layout="center"
          className="jobs-dialog"
        >
          <DialogHeader>
            <DialogTitle>编辑岗位</DialogTitle>
            <DialogDescription>岗位字段修改不影响历史 JD 原文。</DialogDescription>
          </DialogHeader>
          {draft && (
            <form
              className="jobs-fields"
              onSubmit={(event) => {
                event.preventDefault();
                if (draft.role.trim() && !update.isPending) update.mutate(draft);
              }}
            >
              <fieldset disabled={update.isPending}>
                <JobFieldsEditor value={draft} onChange={setDraft} />
              </fieldset>
              <JobError error={update.error} />
              <Flex gap="2" justify="end">
                <Button
                  type="button"
                  variant="soft"
                  onClick={closeEditor}
                  disabled={update.isPending}
                >
                  取消
                </Button>
                <Button type="submit" loading={update.isPending} disabled={!draft.role.trim()}>
                  保存岗位
                </Button>
              </Flex>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function JobOverview({ job }: { job: JobDetail }) {
  return (
    <div className="jobs-fields">
      {job.notes && (
        <section>
          <Heading as="h3" size="3">
            岗位备注
          </Heading>
          <div className="jobs-prose">{job.notes}</div>
        </section>
      )}
      <Heading as="h3" size="3">
        遇见记录{" "}
        <Text color="gray" size="2">
          {job.encounter_count} 次
        </Text>
      </Heading>
      {job.encounters.map((encounter, index) => (
        <details key={encounter.id} open={index === 0} className="jobs-disclosure">
          <summary>
            {[
              encounter.observed_at
                ? new Date(encounter.observed_at).toLocaleString("zh-CN")
                : encounter.date,
              encounter.platform,
              encounter.contact,
              encounter.salary,
            ]
              .filter(Boolean)
              .join(" · ")}
          </summary>
          {encounter.source_url && (
            <a href={encounter.source_url} target="_blank" rel="noreferrer">
              查看岗位原文
            </a>
          )}
          {encounter.notes && (
            <div className="jobs-prose">
              <Text weight="medium">备注：</Text>
              {encounter.notes}
            </div>
          )}
          <Text as="p" size="2" color="gray">
            JD 原文
          </Text>
          <div className="jobs-original-jd jobs-prose">{encounter.raw_jd}</div>
        </details>
      ))}
    </div>
  );
}
