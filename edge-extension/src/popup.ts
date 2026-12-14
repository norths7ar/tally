import { localOrigin, type Job, type VisitResult } from "./api.js";
import type { PanelCommand, PanelState, Reply } from "./contracts.js";
import { diagnosePage } from "./diagnose.js";
import { diagnoseChatPage } from "./diagnose-chat.js";
import { renderMarkdown } from "./markdown.js";
import { normalizeSalary } from "./salary.js";
import { JobWriteQueue, type FieldDraft } from "./editor.js";
import type { ChatTarget } from "./send-page.js";
import { readRenamedStorage } from "./renamed-storage.js";
import { deliveryActive, deliveryNoticeRemaining } from "./send-contracts.js";

function element<T extends HTMLElement>(id: string, type: { new (): T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Missing element: ${id}`);
  return found;
}
const el = (id: string) => element(id, HTMLElement);
const button = (id: string) => element(id, HTMLButtonElement);
const date = (value: string) => new Date(value).toLocaleString("zh-CN");
const statusLabel = (value: string) => (value === "已跳过" ? "已放弃" : value);
const isJobPage = (url: string | undefined) =>
  /^https:\/\/(www\.)?zhipin\.com\/(web\/geek\/jobs|job_detail\/)/.test(url ?? "");

let targetTab = Number.NaN;
let targetWindow = Number.NaN;
let generation = 0;
let requestSequence = 0;
let appliedSequence = 0;
let current: PanelState | undefined;
let renderedState = "";
let renderedJob = "";
let renderedDelivery = "";
let deliveryNoticeTimer: number | undefined;
let dismissingDelivery: string | undefined;
let polling = false;
let disposed = false;
let supportedPage = false;
let bossPage = false;
let addressDraft: string | undefined;
let connectedOrigin = "";
let sendReview: { target: JobTarget; expected: ChatTarget; requestId: string } | undefined;
let sendingConfirmation = false;
type EditField = "salary" | "notes";
interface JobTarget {
  tabId: number;
  epoch: number;
  origin: string;
  jobId: number;
  key: string;
}
interface UndoDecision {
  previous: Job["status"];
  next: Job["status"];
  expires: number;
}
const drafts: Record<EditField, Map<string, FieldDraft>> = { salary: new Map(), notes: new Map() };
const editingTargets = new Map<EditField, JobTarget>();
const savingFields = new Map<string, Promise<boolean>>();
const writes = new JobWriteQueue();
const undoDecisions = new Map<string, UndoDecision>();
const pendingActions = new Set<string>();
const jobKey = (state: PanelState | undefined) =>
  state?.result ? `${state.origin}:${state.result.job.id}` : "";
const contextKey = () => `${targetTab}:${current?.origin}:${current?.snapshot?.jobUrl ?? ""}`;

function say(message: string, error = false) {
  el("status").textContent = message;
  el("status").hidden = !message;
  el("status").classList.toggle("error", error);
}
function feedback(message: string, error = false) {
  messageAt("feedback", message, error);
}
function messageAt(id: string, message: string, error = false) {
  el(id).textContent = message;
  el(id).hidden = !message;
  el(id).classList.toggle("error", error);
}
function busy(id: string) {
  return pendingActions.has(`${contextKey()}:${id}`);
}
function updateView(state: PanelState) {
  current = state;
  connectedOrigin = state.origin;
  const { events: _events, ...visible } = state;
  void _events;
  const key = JSON.stringify(visible);
  if (key !== renderedState) {
    render(state);
    renderedState = key;
  }
}
async function command(type: PanelCommand["type"], values: Record<string, unknown> = {}) {
  return sendCommand(type, values, { tabId: targetTab, epoch: generation });
}
async function sendCommand(
  type: PanelCommand["type"],
  values: Record<string, unknown>,
  target: { tabId: number; epoch: number },
) {
  const { tabId, epoch } = target;
  const sequence = ++requestSequence;
  const reply: Reply = await chrome.runtime.sendMessage({ type, tabId, ...values });
  if (!reply?.ok) throw new Error(reply?.error || "扩展后台未响应，请重新打开侧栏。");
  if (epoch === generation && tabId === targetTab && sequence >= appliedSequence) {
    appliedSequence = sequence;
    updateView(reply.state);
  }
  return reply.state;
}

function relatedElement(related: VisitResult["related"][number], origin: string) {
  const item = document.createElement("div");
  item.className = "related-job";
  const label = document.createElement("strong");
  label.textContent = `${statusLabel(related.status)} · ${related.reason}`;
  const link = document.createElement("a");
  link.href = `${origin}/jobs?tab=library&job=${related.id}`;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = `${related.role} · ${related.contact || "联系人未知"}`;
  item.append(label, link);
  return item;
}
function renderHistory(value: VisitResult, origin: string) {
  el("history-label").textContent =
    value.seen_count === 1 ? "首次遇见" : `看过 ${value.seen_count} 次`;
  el("history-times").textContent =
    `首次 ${date(value.first_seen_at)}\n最近 ${date(value.last_seen_at)}`;
  el("visits").replaceChildren();
  for (const encounter of [...value.job.encounters].reverse()) {
    if (!encounter.observed_at) continue;
    const item = document.createElement("li");
    item.textContent = `${date(encounter.observed_at)}${encounter.contact ? ` · ${encounter.contact}` : ""}`;
    el("visits").append(item);
  }
  el("related").replaceChildren();
  el("related-alerts").replaceChildren();
  for (const related of value.related) {
    el("related").append(relatedElement(related, origin));
    if (related.status === "已联系") el("related-alerts").append(relatedElement(related, origin));
  }
  element("tally-job", HTMLAnchorElement).href = `${origin}/jobs?tab=library&job=${value.job.id}`;
}
function renderNotes(value: PanelState) {
  const job = value.result?.job;
  if (!job) return;
  renderField(value, "notes");
}
function renderSalary(value: PanelState) {
  const job = value.result?.job;
  const input = element("salary-input", HTMLInputElement);
  input.disabled = !job;
  if (!job) {
    input.value = value.snapshot?.salary ?? "";
    messageAt("salary-help", "");
    button("salary-retry").hidden = true;
    return;
  }
  renderField(value, "salary");
}
function renderField(value: PanelState, field: EditField) {
  const job = value.result?.job;
  if (!job) return;
  const key = jobKey(value);
  let draft = drafts[field].get(key);
  if (draft?.saved && draft.saving === undefined && draft.value !== job[field]) {
    drafts[field].delete(key);
    draft = undefined;
  }
  const input =
    field === "salary"
      ? element("salary-input", HTMLInputElement)
      : element("notes", HTMLTextAreaElement);
  const next = draft?.value ?? job[field];
  if (input.value !== next) input.value = next;
  const message =
    draft?.error ||
    (draft?.saving !== undefined
      ? "正在保存…"
      : draft?.saved
        ? "已保存"
        : draft
          ? "离开输入框自动保存"
          : "");
  messageAt(field === "salary" ? "salary-help" : "notes-status", message, Boolean(draft?.error));
  button(`${field}-retry`).hidden = !draft?.error;
  button(`${field}-retry`).disabled = draft?.saving !== undefined;
}
function render(value: PanelState) {
  const failedVisits = value.failedVisits ?? [];
  el("failed-visits").hidden = !failedVisits.length;
  el("failed-visits-summary").textContent = `${failedVisits.length} 条浏览记录未保存，需处理`;
  el("failed-visits-list").replaceChildren();
  for (const failed of failedVisits) {
    const item = document.createElement("div");
    item.className = "related-job";
    const title = document.createElement("strong");
    title.textContent = `${failed.role} · ${failed.company}`;
    const detail = document.createElement("p");
    detail.textContent = `${date(failed.observedAt)} · ${failed.error}`;
    item.append(title, detail);
    for (const [type, label] of [
      ["retry-visit", "重试保存"],
      ["discard-visit", "丢弃记录"],
    ] as const) {
      const control = document.createElement("button");
      control.textContent = label;
      control.className = "quiet";
      control.dataset.requestId = failed.requestId;
      control.dataset.command = type;
      control.disabled = pendingActions.has(`queue:${failed.requestId}`);
      item.append(control);
    }
    el("failed-visits-list").append(item);
  }
  const snapshot = supportedPage ? value.snapshot : undefined;
  const job = supportedPage ? value.result?.job : undefined;
  const identity = `${targetTab}:${value.origin}:${snapshot?.jobUrl ?? ""}`;
  const delivery = value.delivery;
  if (renderedDelivery !== (delivery?.id ?? "")) {
    renderedDelivery = delivery?.id ?? "";
    messageAt("delivery-link-status", "");
  }
  const deliveryBusy = Boolean(delivery && deliveryActive(delivery.phase));
  const remaining = delivery ? deliveryNoticeRemaining(delivery) : 0;
  const showDelivery = bossPage && remaining > 0;
  window.clearTimeout(deliveryNoticeTimer);
  deliveryNoticeTimer = undefined;
  if (showDelivery && Number.isFinite(remaining)) {
    deliveryNoticeTimer = window.setTimeout(() => {
      if (current && !disposed) render(current);
    }, remaining);
  }
  el("delivery").hidden = !showDelivery;
  button("dismiss-delivery").hidden = deliveryBusy;
  button("dismiss-delivery").disabled = dismissingDelivery === delivery?.id;
  button("view-conversation").hidden =
    delivery?.chatTabId === undefined && delivery?.workTabId === undefined;
  button("view-conversation").textContent =
    delivery?.chatTabId !== undefined ? "查看会话 ↗" : "查看页面 ↗";
  button("view-conversation").disabled = busy("view-conversation");
  if (delivery) {
    const labels = {
      opening: "正在打开会话",
      verifying: "正在核对收件人",
      sending: "正在发送",
      sent: "已发送",
      failed: "发送未完成",
      uncertain: "发送结果待核实",
    };
    el("delivery-heading").textContent = labels[delivery.phase];
    el("delivery-target").textContent =
      `${delivery.title} · ${delivery.company} · ${delivery.contact}`;
    messageAt(
      "delivery-message",
      delivery.message,
      ["failed", "uncertain"].includes(delivery.phase),
    );
    el("delivery-text").textContent = delivery.text;
  }
  button("review-greeting").disabled =
    !job?.latest_analysis?.greeting ||
    !snapshot?.complete ||
    Boolean(value.pending || value.error || deliveryBusy || sendingConfirmation);
  if (
    sendReview &&
    !sendingConfirmation &&
    (sendReview.target.tabId !== targetTab ||
      sendReview.target.origin !== value.origin ||
      (["jobUrl", "title", "company", "contact"] as const).some(
        (field) => sendReview?.expected[field] !== snapshot?.[field],
      ) ||
      sendReview.target.jobId !== job?.id)
  )
    closeSendReview();
  if (identity !== renderedJob) {
    renderedJob = identity;
    for (const field of ["salary", "notes"] as const) {
      const input =
        field === "salary"
          ? element("salary-input", HTMLInputElement)
          : element("notes", HTMLTextAreaElement);
      if (editingTargets.has(field) && document.activeElement === input) input.blur();
      editingTargets.delete(field);
    }
    feedback("");
    for (const id of ["analysis-feedback", "copy-status", "decision-status"]) messageAt(id, "");
    for (const id of ["history-details", "analysis-details", "source-details"])
      element(id, HTMLDetailsElement).open = false;
  }
  button("follow").disabled = busy("follow");
  button("follow").textContent = value.enabled ? "暂停跟随" : "继续跟随";
  const address = element("tally-url", HTMLInputElement);
  const addressValue = addressDraft ?? value.origin;
  if (address.value !== addressValue) address.value = addressValue;
  button("connect").disabled = busy("connect");
  button("open-tally").disabled = busy("open-tally");
  say(
    !supportedPage
      ? showDelivery
        ? ""
        : "切换到 BOSS 岗位页，侧栏会跟随当前岗位。"
      : value.error || (!value.enabled ? "跟随已暂停" : snapshot ? "" : "等待当前岗位详情…"),
    supportedPage && Boolean(value.error),
  );
  el("save-notice").hidden = !supportedPage || !value.pending;
  el("save-status").textContent = `待保存 ${value.pending} 条浏览记录`;
  button("retry").disabled = busy("retry");
  el("result").hidden = !snapshot;
  el("history").hidden = !job;
  el("decision").hidden = !job;
  el("tally-job").hidden = !job;
  el("source-details").hidden = !snapshot;
  button("copy").disabled = !snapshot || busy("copy");
  button("refresh").disabled = !job || busy("refresh");
  const analysisBusy = Boolean(
    value.analysisBusy || job?.analysis_status === "pending" || busy("analyze"),
  );
  button("analyze").disabled =
    !snapshot?.complete || !job || Boolean(value.pending || value.error) || analysisBusy;
  button("analyze").textContent = analysisBusy
    ? "正在分析…"
    : job?.latest_analysis
      ? "重新分析"
      : "分析这个岗位";
  const analysisError =
    value.analysisError || (job?.analysis_status === "failed" ? job.analysis_error : "");
  const analysisStatus =
    analysisError ||
    (analysisBusy
      ? "AI 分析中，可以继续浏览其他岗位。"
      : snapshot && !snapshot.complete
        ? "当前 JD 不完整，暂不能分析。"
        : job?.analysis_stale
          ? "简历或岗位内容已变化，以下为旧分析，可重新分析。"
          : "");
  el("analysis-status").textContent = analysisStatus;
  el("analysis-status").hidden = !analysisStatus;
  el("analysis-status").classList.toggle("error", Boolean(analysisError));
  if (!snapshot) return;
  for (const key of ["title", "company", "city", "contact", "requirements", "jd"] as const)
    el(key).textContent = snapshot[key] || (key === "contact" ? "招聘者未知" : "未提供");
  const warnings = snapshot.warnings.filter((warning) => !warning.includes("薪资"));
  el("warnings").hidden = !warnings.length;
  el("warnings").textContent = warnings.join("；");
  renderSalary(value);
  const link = element("job-link", HTMLAnchorElement);
  link.hidden = !snapshot.jobUrl;
  if (snapshot.jobUrl) link.href = snapshot.jobUrl;
  else link.removeAttribute("href");
  el("timestamp").textContent = `读取于 ${date(snapshot.capturedAt)}`;
  if (value.result) renderHistory(value.result, value.origin);
  const analysis = job?.latest_analysis;
  document
    .querySelector(".analysis-workspace")
    ?.classList.toggle("has-analysis", Boolean(analysis));
  el("analysis-result").hidden = !analysis;
  el("analysis-empty").hidden = Boolean(analysis || analysisBusy);
  button("copy-greeting").disabled = !analysis?.greeting || busy("copy-greeting");
  el("greeting-section").hidden = !analysis?.greeting;
  if (analysis) {
    el("match-level").textContent = `${analysis.match_level}匹配`;
    el("analysis-time").textContent = date(analysis.created_at);
    el("verdict").textContent = analysis.verdict;
    const analysisText = el("analysis-text");
    if (analysisText.dataset.source !== analysis.analysis_markdown) {
      renderMarkdown(analysisText, analysis.analysis_markdown);
      analysisText.dataset.source = analysis.analysis_markdown;
    }
    el("greeting").textContent = analysis.greeting || "";
  }
  const savingStatus = ["mark-contacted", "mark-skipped", "mark-undecided", "undo-decision"].some(
    busy,
  );
  for (const [id, status] of [
    ["mark-contacted", "已联系"],
    ["mark-skipped", "已跳过"],
    ["mark-undecided", "待决定"],
  ]) {
    if (!id) continue;
    button(id).disabled = savingStatus;
    button(id).setAttribute("aria-pressed", String(job?.status === status));
  }
  const key = jobKey(value);
  const undo = undoDecisions.get(key);
  if (undo && (undo.expires <= Date.now() || job?.status !== undo.next)) undoDecisions.delete(key);
  button("undo-decision").hidden = !undoDecisions.has(key);
  button("undo-decision").disabled = savingStatus;
  renderNotes(value);
}

el("failed-visits-list").addEventListener("click", (event) => {
  const control = event.target;
  if (!(control instanceof HTMLButtonElement)) return;
  const requestId = control.dataset.requestId;
  const type = control.dataset.command;
  if (!requestId || (type !== "retry-visit" && type !== "discard-visit")) return;
  const failed = current?.failedVisits?.find((item) => item.requestId === requestId);
  if (!failed || pendingActions.has(`queue:${requestId}`)) return;
  if (
    type === "discard-visit" &&
    !window.confirm(
      `丢弃「${failed.role} · ${failed.company}」的这条未保存浏览记录？此操作无法撤销。`,
    )
  )
    return;
  pendingActions.add(`queue:${requestId}`);
  messageAt("queue-feedback", "");
  if (current) render(current);
  void command(type, { requestId })
    .catch((error: unknown) => {
      messageAt(
        "queue-feedback",
        error instanceof Error ? error.message : "操作失败，请重试。",
        true,
      );
    })
    .finally(() => {
      pendingActions.delete(`queue:${requestId}`);
      if (current) render(current);
    });
});

function action(id: string, work: () => Promise<string | void>, feedbackId = "feedback") {
  button(id).addEventListener("click", () => {
    const context = contextKey();
    const key = `${context}:${id}`;
    if (pendingActions.has(key)) return;
    pendingActions.add(key);
    messageAt(feedbackId, "");
    if (current) render(current);
    void work()
      .then((message) => {
        if (context === contextKey() && message) messageAt(feedbackId, message);
      })
      .catch((error: unknown) => {
        if (context === contextKey())
          messageAt(
            feedbackId,
            error instanceof Error ? error.message : "操作失败，请重试。",
            true,
          );
      })
      .finally(() => {
        pendingActions.delete(key);
        if (current) render(current);
      });
  });
}
const currentJob = () => {
  const job = current?.result?.job;
  if (!job) throw new Error("请等待当前岗位保存完成。");
  return job;
};
function captureJob(): JobTarget {
  const job = currentJob();
  return {
    tabId: targetTab,
    epoch: generation,
    origin: current!.origin,
    jobId: job.id,
    key: jobKey(current),
  };
}
function assertTargetOrigin(target: JobTarget) {
  if (connectedOrigin !== target.origin) throw new Error("拾记地址已变化，请回到原岗位重试。");
}
function updateJob(
  target: JobTarget,
  changes: { salary?: string; notes?: string; status?: Job["status"] },
) {
  return writes.run(target.key, async () => {
    assertTargetOrigin(target);
    return sendCommand("update-job", { jobId: target.jobId, ...changes }, target);
  });
}
async function saveDraft(target: JobTarget, field: EditField): Promise<boolean> {
  const savingKey = `${target.key}:${field}`;
  const active = savingFields.get(savingKey);
  if (active) return active;
  const task = (async () => {
    while (true) {
      const draft = drafts[field].get(target.key);
      if (!draft || draft.saved) return true;
      const submitted = draft.value;
      draft.error = "";
      draft.saving = submitted;
      if (current) render(current);
      try {
        const value = field === "salary" ? normalizeSalary(submitted) : submitted.trim();
        await updateJob(target, { [field]: value });
        const latest = drafts[field].get(target.key);
        if (latest?.value === submitted) {
          latest.value = value;
          latest.saved = true;
          latest.error = "";
        }
      } catch (error) {
        const latest = drafts[field].get(target.key);
        if (latest) latest.error = error instanceof Error ? error.message : "保存失败，请重试。";
        return false;
      } finally {
        const latest = drafts[field].get(target.key);
        if (latest) latest.saving = undefined;
        if (current) render(current);
      }
    }
  })();
  savingFields.set(savingKey, task);
  try {
    return await task;
  } finally {
    savingFields.delete(savingKey);
  }
}
for (const field of ["salary", "notes"] as const) {
  const input =
    field === "salary"
      ? element("salary-input", HTMLInputElement)
      : element("notes", HTMLTextAreaElement);
  input.addEventListener("focus", () => {
    if (current?.result) editingTargets.set(field, captureJob());
  });
  input.addEventListener("input", () => {
    const target = editingTargets.get(field);
    if (!target) return;
    const previous = drafts[field].get(target.key);
    drafts[field].set(target.key, {
      value: input.value,
      saving: previous?.saving,
      error: "",
      saved: false,
    });
    if (current) renderField(current, field);
  });
  input.addEventListener("blur", () => {
    const target = editingTargets.get(field);
    editingTargets.delete(field);
    if (target) void saveDraft(target, field);
  });
  if (field === "salary")
    input.addEventListener("keydown", (event) => {
      if (event instanceof KeyboardEvent && event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        input.blur();
      }
    });
  action(
    `${field}-retry`,
    async () => {
      await saveDraft(captureJob(), field);
    },
    field === "salary" ? "salary-help" : "notes-status",
  );
}
const toolsDialog = element("tools-dialog", HTMLDialogElement);
button("tools").addEventListener("click", () => toolsDialog.showModal());
button("close-tools").addEventListener("click", () => toolsDialog.close());
const sendDialog = element("send-dialog", HTMLDialogElement);
function closeSendReview() {
  if (sendingConfirmation) return;
  sendDialog.close();
  sendReview = undefined;
}
button("close-send").addEventListener("click", closeSendReview);
button("cancel-send").addEventListener("click", closeSendReview);
sendDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeSendReview();
});
button("review-greeting").addEventListener("click", () => {
  const snapshot = current?.snapshot;
  const greeting = current?.result?.job.latest_analysis?.greeting;
  if (!supportedPage || !snapshot || !greeting || sendingConfirmation) return;
  const { jobUrl, title, company, contact } = snapshot;
  sendReview = {
    target: captureJob(),
    expected: { jobUrl, title, company, contact },
    requestId: crypto.randomUUID(),
  };
  el("send-job").textContent = snapshot.title;
  el("send-recipient").textContent = `${snapshot.company} · ${snapshot.contact || "联系人未识别"}`;
  element("send-text", HTMLTextAreaElement).value = greeting;
  messageAt("send-error", "");
  button("confirm-send").disabled = !snapshot.contact || !snapshot.company;
  if (!snapshot.contact || !snapshot.company)
    messageAt("send-error", "请先确认岗位公司和联系人。", true);
  sendDialog.showModal();
});
element("send-form", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  const review = sendReview;
  if (!review || sendingConfirmation) return;
  const text = element("send-text", HTMLTextAreaElement).value.trim();
  if (!text) {
    messageAt("send-error", "请填写招呼语。", true);
    return;
  }
  if (
    review.target.epoch !== generation ||
    (["jobUrl", "title", "company", "contact"] as const).some(
      (field) => review.expected[field] !== current?.snapshot?.[field],
    )
  ) {
    closeSendReview();
    return;
  }
  sendingConfirmation = true;
  button("confirm-send").disabled = true;
  button("close-send").disabled = true;
  button("cancel-send").disabled = true;
  element("send-text", HTMLTextAreaElement).disabled = true;
  messageAt("send-error", "");
  void sendCommand(
    "send-greeting",
    {
      jobId: review.target.jobId,
      text,
      requestId: review.requestId,
      expected: review.expected,
    },
    review.target,
  )
    .then(() => {
      sendDialog.close();
      sendReview = undefined;
    })
    .catch((error: unknown) => {
      messageAt("send-error", error instanceof Error ? error.message : "无法启动发送。", true);
    })
    .finally(() => {
      sendingConfirmation = false;
      button("confirm-send").disabled = false;
      button("close-send").disabled = false;
      button("cancel-send").disabled = false;
      element("send-text", HTMLTextAreaElement).disabled = false;
      if (current) render(current);
    });
});
function outsideTools(event: MouseEvent): boolean {
  const rect = toolsDialog.getBoundingClientRect();
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  );
}
let backdropPointerDown = false;
toolsDialog.addEventListener("pointerdown", (event) => {
  backdropPointerDown = outsideTools(event);
});
toolsDialog.addEventListener("click", (event) => {
  const unsavedAddress = addressDraft !== undefined && addressDraft !== current?.origin;
  const unsavedJob = Object.values(drafts).some((fields) =>
    [...fields.values()].some((draft) => !draft.saved || draft.saving !== undefined),
  );
  if (backdropPointerDown && outsideTools(event) && !unsavedAddress && !unsavedJob)
    toolsDialog.close();
  backdropPointerDown = false;
});
action("follow", async () => {
  if (current) await command("toggle", { enabled: !current.enabled });
});
action(
  "retry",
  async () => {
    await command("retry");
  },
  "status",
);
action(
  "refresh",
  async () => {
    await command("refresh");
  },
  "analysis-feedback",
);
action(
  "analyze",
  async () => {
    const target = captureJob();
    if (!(await saveDraft(target, "salary")))
      throw new Error("薪资未保存，请先修正或重试薪资输入。");
    await writes.run(target.key, async () => {
      assertTargetOrigin(target);
      await sendCommand("analyze", { jobId: target.jobId }, target);
    });
  },
  "analysis-feedback",
);
for (const [id, status] of [
  ["mark-contacted", "已联系"],
  ["mark-undecided", "待决定"],
  ["mark-skipped", "已跳过"],
] as const) {
  action(
    id,
    async () => {
      const previous = currentJob().status;
      if (previous === status) return;
      const target = captureJob();
      const value = await updateJob(target, { status });
      if (value.result?.job.id === target.jobId && value.result.job.status === status) {
        undoDecisions.set(target.key, { previous, next: status, expires: Date.now() + 8000 });
        window.setTimeout(() => {
          if (current) render(current);
        }, 8100);
      }
      return `已标记${statusLabel(status)}`;
    },
    "decision-status",
  );
}
action(
  "undo-decision",
  async () => {
    const target = captureJob();
    const undo = undoDecisions.get(target.key);
    if (!undo || undo.expires <= Date.now() || currentJob().status !== undo.next) return;
    await updateJob(target, { status: undo.previous });
    undoDecisions.delete(target.key);
    return `已恢复为${statusLabel(undo.previous)}`;
  },
  "decision-status",
);

element("tally-url", HTMLInputElement).addEventListener("input", () => {
  addressDraft = element("tally-url", HTMLInputElement).value;
});
action("connect", async () => {
  el("connection-status").textContent = "正在检查连接…";
  const submitted = element("tally-url", HTMLInputElement).value;
  const origin = localOrigin(submitted);
  try {
    await command("configure", { origin });
  } catch (error) {
    el("connection-status").textContent = "连接未成功，配置未更改。";
    throw error;
  }
  if (addressDraft === submitted) addressDraft = undefined;
  el("connection-status").textContent = `已连接 ${origin}`;
});
action("open-tally", async () => {
  if (current) await chrome.tabs.create({ url: `${current.origin}/jobs`, active: true });
});
action("copy", async () => {
  const job = current?.snapshot;
  if (!job) throw new Error("当前没有可复制的岗位。");
  await navigator.clipboard.writeText(
    [
      `岗位：${job.title}`,
      `公司：${job.company}`,
      `城市：${job.city}`,
      `薪资：${current?.result?.job.salary || job.salary || "未提供"}`,
      `岗位链接：${job.jobUrl}`,
      "",
      job.jd,
    ].join("\n"),
  );
  return "已复制当前岗位";
});
action(
  "copy-greeting",
  async () => {
    const greeting = currentJob().latest_analysis?.greeting;
    if (!greeting) throw new Error("当前没有可复制的招呼语。");
    await navigator.clipboard.writeText(greeting);
    return "已复制";
  },
  "copy-status",
);
button("dismiss-delivery").addEventListener("click", () => {
  const delivery = current?.delivery;
  if (!delivery || deliveryActive(delivery.phase) || dismissingDelivery) return;
  dismissingDelivery = delivery.id;
  messageAt("delivery-link-status", "");
  if (current) render(current);
  void command("dismiss-delivery", { deliveryId: delivery.id })
    .catch((error: unknown) => {
      if (current?.delivery?.id === delivery.id)
        messageAt(
          "delivery-link-status",
          error instanceof Error ? error.message : "关闭提示失败，请重试。",
          true,
        );
    })
    .finally(() => {
      dismissingDelivery = undefined;
      if (current) render(current);
    });
});
action(
  "view-conversation",
  async () => {
    const delivery = current?.delivery;
    const tabId = delivery?.chatTabId ?? delivery?.workTabId;
    if (tabId === undefined) throw new Error("发送页面尚未打开。");
    const tab = await chrome.tabs.get(tabId).catch(() => {
      throw new Error("发送页面已关闭，可在 BOSS 消息列表查看。");
    });
    const url = new URL(tab.url ?? "about:blank");
    const isWorkPage = `${url.origin}${url.pathname}` === delivery?.jobUrl;
    if (
      !isWorkPage &&
      !/^https:\/\/(www\.)?zhipin\.com\/web\/geek\/chat(?:[/?#]|$)/.test(tab.url ?? "")
    )
      throw new Error("发送页面已离开原岗位或会话，请从 BOSS 手动查看。");
    await chrome.tabs.update(tabId, { active: true });
    if (tab.windowId !== targetWindow) await chrome.windows.update(tab.windowId, { focused: true });
  },
  "delivery-link-status",
);
function downloadDiagnostic(report: unknown, kind: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `tally-boss-${kind}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
action(
  "export-chat-diagnostics",
  async () => {
    const tabId = targetTab;
    if (!bossPage) throw new Error("请先打开 BOSS 会话页面。");
    const frames = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: diagnoseChatPage,
    });
    downloadDiagnostic(
      {
        version: chrome.runtime.getManifest().version,
        capturedAt: new Date().toISOString(),
        frames: frames.map((frame) => ({ frameId: frame.frameId, ...frame.result })),
      },
      "chat-diagnostic",
    );
    return "会话结构已导出，不含聊天正文或输入内容。";
  },
  "diagnostic-status",
);
action("export-diagnostics", async () => {
  button("export-diagnostics").disabled = true;
  el("diagnostic-status").textContent = "正在采集岗位区域…";
  const tabId = targetTab;
  try {
    const state = await command("state");
    const frames = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: diagnosePage,
    });
    const stored = await readRenamedStorage(chrome.storage.local, {
      tallyLastDeliveryDiagnostic: "trackerLastDeliveryDiagnostic",
    });
    const report = {
      version: chrome.runtime.getManifest().version,
      capturedAt: new Date().toISOString(),
      frames: frames.map((frame) => ({ frameId: frame.frameId, ...frame.result })),
      extraction: state.snapshot,
      following: state.enabled,
      pending: state.pending,
      error: state.error,
      events: state.events,
      lastDeliveryDiagnostic: stored.tallyLastDeliveryDiagnostic,
    };
    downloadDiagnostic(report, "diagnostic");
    el("diagnostic-status").textContent = "诊断已导出到本机。";
  } finally {
    button("export-diagnostics").disabled = !supportedPage;
  }
});

async function poll() {
  if (polling || disposed || document.hidden || !current) return;
  polling = true;
  const epoch = generation;
  try {
    await command("state");
  } catch (error) {
    if (epoch === generation)
      say(error instanceof Error ? error.message : "无法读取后台状态。", true);
  } finally {
    polling = false;
  }
}
async function selectTab(tabId: number) {
  closeSendReview();
  for (const [field, target] of editingTargets) void saveDraft(target, field);
  editingTargets.clear();
  const epoch = ++generation;
  targetTab = tabId;
  supportedPage = false;
  bossPage = false;
  current = undefined;
  renderedState = "";
  renderedJob = "";
  el("result").hidden = true;
  el("save-notice").hidden = true;
  el("failed-visits").hidden = true;
  el("delivery").hidden = true;
  el("tally-job").hidden = true;
  el("source-details").hidden = true;
  button("copy").disabled = true;
  button("follow").disabled = true;
  button("open-tally").disabled = true;
  button("connect").disabled = true;
  button("export-diagnostics").disabled = true;
  button("export-chat-diagnostics").disabled = true;
  feedback("");
  say("读取当前标签页…");
  const tab = await chrome.tabs.get(tabId);
  if (epoch !== generation) return;
  supportedPage = isJobPage(tab.url);
  bossPage = /^https:\/\/(www\.)?zhipin\.com\//.test(tab.url ?? "");
  button("export-chat-diagnostics").disabled = !bossPage;
  await command(supportedPage ? "attach" : "state");
  if (epoch !== generation) return;
  button("export-diagnostics").disabled = !supportedPage;
}
function switchTab(tabId: number) {
  void selectTab(tabId).catch((error: unknown) => {
    if (targetTab === tabId)
      say(error instanceof Error ? error.message : "无法读取当前标签页。", true);
  });
}
chrome.tabs.onActivated.addListener((info) => {
  if (info.windowId === targetWindow) switchTab(info.tabId);
});
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (tabId === targetTab && (info.url !== undefined || info.status === "complete"))
    switchTab(tabId);
});
window.addEventListener("pagehide", () => {
  disposed = true;
  window.clearTimeout(deliveryNoticeTimer);
});
window.addEventListener("focus", () => {
  void poll();
});
async function init() {
  const window = await chrome.windows.getCurrent();
  if (window.id === undefined) throw new Error("未找到当前浏览器窗口。");
  targetWindow = window.id;
  const [active] = await chrome.tabs.query({ active: true, windowId: targetWindow });
  if (active?.id === undefined) throw new Error("请在 BOSS 岗位页打开侧栏。");
  await selectTab(active.id);
  globalThis.setInterval(() => void poll(), 1000);
}
void init().catch((error: unknown) =>
  say(error instanceof Error ? error.message : "初始化失败", true),
);
