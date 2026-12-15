import { Badge, Button, Flex, Text } from "@radix-ui/themes";
import { useState } from "react";
import type { JobDetail } from "@/api/jobs";
import { canDiscard } from "@/components/editor-dismiss";
import { UnsavedChanges } from "@/components/unsaved-changes";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { JobDetailPanel } from "./job-detail";
import { JobError } from "./job-fields";
import { JobCompose } from "./job-compose";
import { IntakeReview } from "./intake-review";
import { JobWorkspace } from "./job-workspace";
import { useJobDetail } from "./use-job-detail";
import { useJobSource } from "./use-job-source";
import { createComposeDraft } from "./job-options";
import { type EvaluationStage, useJobEvaluation } from "./use-job-evaluation";

export function JobEvaluateWorkspace({
  stage,
  change,
  onEvaluated,
  onUpdateJob,
  onOpenProfile,
  onOpenLibrary,
}: {
  stage: EvaluationStage;
  change: (stage: EvaluationStage) => void;
  onEvaluated: (job: JobDetail) => void;
  onUpdateJob: (job: JobDetail) => void;
  onOpenProfile: () => void;
  onOpenLibrary: (id: number) => void;
}) {
  const [draft, setDraft] = useState(createComposeDraft);
  const [reviewDirty, setReviewDirty] = useState(false);
  const {
    intakes: queue,
    currentIntake,
    busy,
    review,
    select,
    reset,

    discard,
    confirmDiscard,
    setConfirmDiscard,

    submission,
  } = useJobEvaluation(
    stage,
    (next) => {
      setDraft(createComposeDraft());
      change(next);
    },
    onEvaluated,
  );
  const { data: intakes, error: intakesError } = queue;
  const evaluatedJobId = stage.kind === "result" ? stage.jobId : null;
  const detail = useJobDetail(evaluatedJobId);
  const source = useJobSource(detail.data, currentIntake);
  const hasDraft =
    stage.kind === "compose" &&
    Boolean(draft.rawJd || draft.contact || draft.notes || draft.salary || draft.customPlatform);
  function allowSwitch() {
    return canDiscard(hasDraft || reviewDirty);
  }
  return (
    <div className="jobs-fields">
      {evaluatedJobId === null && <UnsavedChanges busy={busy} dirty={hasDraft || reviewDirty} />}
      {intakesError && (
        <Flex align="center" gap="2" wrap="wrap">
          <JobError error={`未能读取待处理的 JD：${intakesError.message}`} />
          <Button size="1" variant="soft" onClick={() => void queue.refetch()}>
            重试
          </Button>
        </Flex>
      )}

      {!!intakes?.length && (
        <section aria-label="待处理的 JD" className="jobs-pending">
          <Text size="2" weight="medium">
            待处理 JD
          </Text>
          {intakes.map((item) => (
            <Button
              key={item.id}
              size="1"
              disabled={busy}
              variant={currentIntake?.id === item.id ? "solid" : "soft"}
              color={currentIntake?.id === item.id ? undefined : "gray"}
              onClick={() => {
                if (!allowSwitch()) return;
                select(item);
              }}
            >
              {item.fields?.role || `${item.encounter.date} · ${item.encounter.platform}`}
              {item.status === "failed" && (
                <Badge color="amber" size="1">
                  提取失败
                </Badge>
              )}
              {item.candidates.length > 0 && item.status === "ready" && (
                <Badge color="gray" size="1">
                  疑似重复
                </Badge>
              )}
            </Button>
          ))}
        </section>
      )}

      {evaluatedJobId !== null ? (
        <JobWorkspace
          left={source}
          right={{
            title: "评估结果",
            contentKey: evaluatedJobId,
            content: (
              <div className="jobs-fields jobs-pane-padded">
                <div className="jobs-eval-result-bar">
                  <Text size="2" color="gray">
                    {detail.data?.analysis_status === "pending" ? "正在生成匹配分析…" : null}
                  </Text>
                  <Flex gap="2" wrap="wrap">
                    <Button size="2" variant="soft" onClick={() => onOpenLibrary(evaluatedJobId)}>
                      在岗位库查看
                    </Button>
                    <Button size="2" onClick={reset}>
                      评估下一份 JD
                    </Button>
                  </Flex>
                </div>
                {detail.isPending && (
                  <p className="loading-message" role="status">
                    正在读取评估结果…
                  </p>
                )}
                {detail.isError && (
                  <Flex align="center" gap="2" wrap="wrap">
                    <JobError error={detail.error} />
                    <Button size="1" variant="soft" onClick={() => void detail.refetch()}>
                      重试
                    </Button>
                  </Flex>
                )}
                {detail.data && (
                  <JobDetailPanel
                    currentEvaluation
                    key={detail.data.id}
                    job={detail.data}
                    onUpdate={onUpdateJob}
                  />
                )}
              </div>
            ),
          }}
        />
      ) : currentIntake ? (
        <JobWorkspace
          left={source}
          right={{
            title: "确认 JD",
            contentKey: currentIntake.id,
            content: (
              <div className="jobs-fields jobs-pane-padded">
                <Flex justify="between" align="center" gap="2" wrap="wrap">
                  <Text size="3" weight="medium">
                    {currentIntake.candidates.length ? "检测到可能重复的岗位" : "确认 JD 信息"}
                    <Text size="2" color="gray">
                      {" "}
                      · {currentIntake.encounter.date} · {currentIntake.encounter.platform}
                    </Text>
                  </Text>
                  <Flex gap="2" wrap="wrap">
                    <Button
                      type="button"
                      size="2"
                      variant="soft"
                      disabled={busy}
                      onClick={() => {
                        if (allowSwitch()) reset();
                      }}
                    >
                      返回录入新 JD
                    </Button>
                    <Button
                      type="button"
                      size="2"
                      color="red"
                      variant="soft"
                      loading={discard.isPending}
                      disabled={busy || currentIntake.status === "saved"}
                      onClick={() => {
                        discard.reset();
                        setConfirmDiscard(currentIntake.id);
                      }}
                    >
                      丢弃
                    </Button>
                  </Flex>
                </Flex>
                {currentIntake.status === "saved" && currentIntake.job_id !== null ? (
                  <Button type="button" onClick={() => onOpenLibrary(currentIntake.job_id!)}>
                    在岗位库查看已保存的岗位
                  </Button>
                ) : (
                  <IntakeReview
                    key={`${currentIntake.id}-${currentIntake.status}-${review.revision}`}
                    intake={currentIntake}
                    busy={busy}
                    retrying={review.retrying}
                    saving={review.saving}
                    error={review.error}
                    onSave={(body) => review.save(currentIntake.id, body)}
                    onDirty={setReviewDirty}
                    onRetry={() => {
                      if (allowSwitch()) review.retry(currentIntake.id);
                    }}
                  />
                )}
              </div>
            ),
          }}
        />
      ) : (
        <JobCompose
          draft={draft}
          setDraft={setDraft}
          submission={submission}
          onOpenProfile={onOpenProfile}
        />
      )}
      <Dialog
        open={confirmDiscard !== null}
        onOpenChange={(open) => {
          if (!open && !discard.isPending) setConfirmDiscard(null);
        }}
      >
        <DialogContent layout="center">
          <DialogHeader>
            <DialogTitle>丢弃待确认的 JD？</DialogTitle>
            <DialogDescription>已保存的岗位记录会保留。</DialogDescription>
          </DialogHeader>
          <JobError error={discard.error} />
          <Flex justify="end" gap="2">
            <Button
              variant="soft"
              disabled={discard.isPending}
              onClick={() => setConfirmDiscard(null)}
            >
              取消
            </Button>
            <Button
              color="red"
              loading={discard.isPending}
              disabled={confirmDiscard === null}
              onClick={() => {
                if (confirmDiscard !== null) discard.mutate(confirmDiscard);
              }}
            >
              丢弃
            </Button>
          </Flex>
        </DialogContent>
      </Dialog>
    </div>
  );
}
