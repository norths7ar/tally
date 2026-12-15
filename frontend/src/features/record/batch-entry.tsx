import { keys } from "@/api/query-keys";
import { Button, Popover } from "@radix-ui/themes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  History,
} from "lucide-react";
import { useRef, useState } from "react";
import { api } from "@/api/client";
import { invalidateCapture } from "@/api/invalidate";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { today } from "@/lib/date";
import { Feedback } from "@/components/form-fields";
import {
  beginCaptureSubmission,
  completeCaptureSubmission,
  updateCaptureDraft,
  useCaptureDraft,
} from "./capture-draft";
import "./batch-entry.css";

export function BatchEntry() {
  const queryClient = useQueryClient();
  const { draft, storageError } = useCaptureDraft();
  const [message, setMessage] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const submit = useMutation({
    mutationFn: () => {
      const pending = beginCaptureSubmission();
      return api
        .submitCapture(pending.text, pending.date, pending.key)
        .then((result) => ({ result, key: pending.key }));
    },
    onSuccess: ({ result, key }) => {
      completeCaptureSubmission(key);
      setMessage(result.duplicate ? "这段记录已收到。" : "已收下，后台整理中。");
      void invalidateCapture(queryClient);
      input.current?.focus();
    },
  });
  return (
    <form
      className="content-panel record-composer batch-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!submit.isPending && (draft.pending || (draft.text.trim() && draft.date)))
          submit.mutate();
      }}
    >
      <RecordDate value={draft.date} />
      <textarea
        aria-label="随手记"
        ref={input}
        className="batch-input"
        value={draft.text}
        onChange={(event) => updateCaptureDraft({ text: event.target.value })}
        placeholder={"午饭 32 元，吃了番茄牛腩饭\n下班坐地铁 6 元"}
      />
      {storageError && (
        <p role="alert" className="feedback-error">
          {storageError}
        </p>
      )}
      {draft.pending && !submit.isPending && (
        <p className="help-text">
          上次提交尚未确认。点击下方按钮安全重试；当前输入的新内容会保留。
        </p>
      )}
      <div className="composer-footer">
        <CaptureHistory />
        <span className="help-text">Ctrl + Enter</span>
        <Button
          type="submit"
          data-primary-action="true"
          disabled={submit.isPending || (!draft.pending && (!draft.text.trim() || !draft.date))}
        >
          {submit.isPending ? "正在收下…" : draft.pending ? "确认上次提交" : "记录"}
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
      <Feedback message={message} error={submit.error} />
    </form>
  );
}

function CaptureHistory() {
  const [open, setOpen] = useState(false);
  const history = useQuery({
    queryKey: keys.history,
    queryFn: api.captureHistory,
    enabled: open,
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        <button type="button" className="history-link">
          <History size={17} />
          历史记录
        </button>
      </DialogTrigger>
      <DialogContent layout="center" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>历史记录</DialogTitle>
        </DialogHeader>
        {history.isPending ? (
          <p>正在读取…</p>
        ) : history.isError ? (
          <Feedback error={history.error} />
        ) : history.data.length ? (
          history.data.map((row) => (
            <article className="history-entry" key={row.id}>
              <time>{row.default_date}</time>
              <p>{row.original_text}</p>
            </article>
          ))
        ) : (
          <p>暂无记录</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RecordDate({ value }: { value: string }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(new Date(value + "T12:00:00"));
  const date = new Date(value + "T12:00:00");
  const y = month.getFullYear(),
    m = month.getMonth();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  function choose(next: string) {
    updateCaptureDraft({ date: next });
    setOpen(false);
  }
  return (
    <div className="record-date">
      <Popover.Root
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (v) setMonth(date);
        }}
      >
        <Popover.Trigger>
          <button type="button">
            <CalendarDays size={19} />
            {date.toLocaleDateString("zh-CN", { dateStyle: "long" })}
            <ChevronDown size={15} />
          </button>
        </Popover.Trigger>
        <Popover.Content align="start" className="date-menu" aria-label="选择日期">
          <header>
            <button
              type="button"
              aria-label="上个月"
              onClick={() => setMonth(new Date(y, m - 1, 1))}
            >
              <ChevronLeft size={17} />
            </button>
            {y} 年 {m + 1} 月
            <button
              type="button"
              aria-label="下个月"
              onClick={() => setMonth(new Date(y, m + 1, 1))}
            >
              <ChevronRight size={17} />
            </button>
          </header>
          <div>
            {Array.from("一二三四五六日", (day) => (
              <span key={day}>{day}</span>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const d = new Date(y, m, i + 1 - offset);
              const key = [
                d.getFullYear(),
                String(d.getMonth() + 1).padStart(2, "0"),
                String(d.getDate()).padStart(2, "0"),
              ].join("-");
              return (
                <button
                  type="button"
                  key={key}
                  aria-label={key}
                  aria-pressed={key === value}
                  className={d.getMonth() !== m ? "outside" : ""}
                  onClick={() => choose(key)}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => choose(today())}>
            今天
          </button>
        </Popover.Content>
      </Popover.Root>
      <span>{date.toLocaleDateString("zh-CN", { weekday: "long" })}</span>
    </div>
  );
}
