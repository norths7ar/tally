import { jobKeys } from "./job-keys";
import { Field } from "@/components/form-fields";
import { Button, Flex, Spinner, Text, TextArea } from "@radix-ui/themes";
import { useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { jobsApi, type JobDetail } from "@/api/jobs";
import { JobError } from "./job-fields";
import { JobMarkdown } from "./job-markdown";
import { formatJobTime } from "./job-options";

type Question = Parameters<typeof jobsApi.ask>[1];
type Attempt = {
  request: Question;
  phase: "sending" | "thinking" | "generating" | "failed" | "completed";
  accepted: boolean;
  text: string;
  reasoning: string;
  error: Error | null;
};
type Props = { job: JobDetail; onUpdate: (value: JobDetail) => void };

export function JobChat(props: Props) {
  return <JobConversation key={props.job.id} {...props} />;
}

function JobConversation({ job, onUpdate }: Props) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const completed = Boolean(
    attempt?.phase === "completed" ||
    (attempt &&
      job.messages.some(
        (message) =>
          message.role === "assistant" && message.request_id === attempt.request.request_id,
      )),
  );
  const accepted = Boolean(
    completed ||
    attempt?.accepted ||
    job.unfinished_questions.some((item) => item.request_id === attempt?.request.request_id),
  );
  const busy = attempt !== null && !completed && attempt.phase !== "failed";
  const unfinished = job.unfinished_questions.filter(
    (item) => item.request_id !== attempt?.request.request_id,
  );

  async function send(request: Question, alreadyAccepted = false) {
    if (controller.current) return;
    const active = new AbortController();
    controller.current = active;
    setDraft("");
    setAttempt({
      request,
      phase: "sending",
      accepted: alreadyAccepted,
      text: "",
      reasoning: "",
      error: null,
    });
    try {
      await jobsApi.ask(
        job.id,
        request,
        (event) => {
          if (active.signal.aborted) return;
          if (event.type === "completed") {
            onUpdate(event.job);
            setAttempt((value) => value && { ...value, phase: "completed" });
            return;
          }
          setAttempt((value) => {
            if (!value) return value;
            switch (event.type) {
              case "accepted":
                return { ...value, accepted: true, phase: "thinking" };
              case "reasoning":
                return { ...value, reasoning: value.reasoning + event.text };
              case "text":
                return { ...value, phase: "generating", text: value.text + event.text };
              default:
                return value;
            }
          });
        },
        active.signal,
      );
    } catch (error) {
      if (active.signal.aborted) return;
      const failure = error instanceof Error ? error : new Error("回复未完成，请重试");
      setAttempt((value) => value && { ...value, phase: "failed", error: failure });
      // A lost acknowledgement does not prove that the server did not receive the question.
      void queryClient.invalidateQueries({ queryKey: jobKeys.detail(job.id) });
    } finally {
      if (controller.current === active) controller.current = null;
    }
  }

  const failed = !completed && attempt?.phase === "failed";
  const status =
    attempt?.phase === "sending"
      ? "发送中…"
      : failed
        ? accepted
          ? "已发出 · 回复未完成"
          : attempt.error instanceof ApiError
            ? "未发出"
            : "未确认送达"
        : attempt?.phase === "generating"
          ? "正在回复…"
          : "已发出 · AI 思考中…";

  return (
    <div className="jobs-fields">
      {job.messages.length ? (
        <ol aria-label="岗位对话" className="jobs-chat-list">
          {job.messages.map((message) => (
            <li key={message.id} className={`jobs-chat-message jobs-chat-${message.role}`}>
              <Flex gap="2" align="baseline" wrap="wrap">
                <Text size="2" weight="medium">
                  {message.role === "user" ? "我" : "AI"}
                </Text>
                <Text size="1" color="gray">
                  {formatJobTime(message.created_at)}
                </Text>
              </Flex>
              {message.role === "assistant" ? (
                <JobMarkdown text={message.content} />
              ) : (
                <div className="jobs-prose">{message.content}</div>
              )}
            </li>
          ))}
        </ol>
      ) : !unfinished.length && !attempt ? (
        <Text as="p" size="2" color="gray">
          还没有追问。
        </Text>
      ) : null}
      {unfinished.map(({ request_id, question, status: savedStatus, error }) => (
        <div className="jobs-chat-message jobs-chat-user jobs-fields" key={request_id}>
          <Text size="2" weight="medium">
            我 · 已发出
          </Text>
          <div className="jobs-prose">{question}</div>
          <Text size="2" color="gray">
            {savedStatus === "pending" ? "AI 正在处理，等待回复…" : "回复未完成"}
          </Text>
          <JobError error={error} />
          <Flex justify="end">
            <Button
              size="2"
              variant="soft"
              disabled={busy || savedStatus === "pending"}
              onClick={() => void send({ request_id, question }, true)}
            >
              重试回复
            </Button>
          </Flex>
        </div>
      ))}
      {attempt && !completed && (
        <>
          <div className="jobs-chat-message jobs-chat-user jobs-fields">
            <Flex gap="2" align="center">
              <Text size="2" weight="medium">
                我
              </Text>
              <Text size="1" color="gray">
                {accepted ? "已发出" : status}
              </Text>
            </Flex>
            <div className="jobs-prose">{attempt.request.question}</div>
          </div>
          <div className="jobs-chat-message jobs-chat-assistant jobs-fields">
            <Flex gap="2" align="center" role="status">
              {busy && <Spinner size="1" />}
              <Text size="2" color="gray">
                {status}
              </Text>
            </Flex>
            {attempt.reasoning && <Reasoning text={attempt.reasoning} />}
            {attempt.text && <JobMarkdown text={attempt.text} />}
            {failed && (
              <>
                <JobError error={attempt.error} />
                {attempt.text && (
                  <Text size="1" color="gray">
                    以上为未完成回复，尚未保存。
                  </Text>
                )}
                <Flex gap="2" justify="end">
                  {!accepted && (
                    <Button
                      size="2"
                      variant="soft"
                      onClick={() => {
                        setDraft(attempt.request.question);
                        setAttempt(null);
                      }}
                    >
                      编辑问题
                    </Button>
                  )}
                  <Button
                    size="2"
                    variant="soft"
                    onClick={() => void send(attempt.request, accepted)}
                  >
                    {accepted ? "重试回复" : "重试发送"}
                  </Button>
                </Flex>
              </>
            )}
          </div>
        </>
      )}
      {attempt && completed && (
        <div className="jobs-fields">
          <Text size="1" color="gray" role="status">
            回复完成
          </Text>
          {attempt.reasoning && <Reasoning text={attempt.reasoning} />}
        </div>
      )}
      <form
        className="jobs-fields"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy || !draft.trim()) return;
          void send({ request_id: crypto.randomUUID(), question: draft.trim() });
        }}
      >
        <Field className="jobs-field" label="关于这个岗位的问题">
          <TextArea
            rows={3}
            maxLength={10000}
            placeholder="例如：对方若问到相关短板怎么回应？或帮忙核对某条任职要求"
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
          />
        </Field>
        <Flex justify="end">
          <Button type="submit" disabled={busy || !draft.trim()}>
            <Send size={14} /> 发送
          </Button>
        </Flex>
      </form>
    </div>
  );
}

function Reasoning({ text }: { text: string }) {
  return (
    <details className="jobs-chat-reasoning">
      <summary>思考过程</summary>
      <div className="jobs-prose">{text}</div>
    </details>
  );
}
