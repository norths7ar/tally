import "./sidebar.js";
import { normalizeSalary } from "./salary.js";
import {
  localOrigin,
  request,
  RequestError,
  type Job,
  type Visit,
  type VisitResult,
} from "./api.js";
import type { PageMessage, PanelCommand, PanelState, Reply } from "./contracts.js";
import { extractJob } from "./extract.js";
import { textKey } from "./snapshot.js";
import { DeliveryController } from "./delivery.js";
import { readRenamedStorage } from "./renamed-storage.js";

interface TabState extends PanelState {
  viewId?: string;
}
interface AnalysisOperation {
  origin: string;
  jobId: number;
  requestId: string;
  busy: boolean;
  error: string;
  previousAnalysisId?: number;
  observedPending?: boolean;
}
interface QueuedVisit {
  tabId: number;
  origin: string;
  visit: Visit;
  failure?: string;
}
interface Stored {
  origin: string;
  enabled: boolean;
  queue: QueuedVisit[];
}
let stored: Stored = { origin: "http://127.0.0.1:18080", enabled: true, queue: [] };
let tabs: Record<string, TabState> = {};
let analyses: Record<string, AnalysisOperation> = {};
const jobKey = (origin: string, jobId: number) => `${origin}/${jobId}`;
const activeAnalyses = new Set<string>();
const updatingJobs = new Set<string>();
const deliveries = new DeliveryController(recordDeliveryContact);
// A decision can also appear in another job's related-history list.
let mutationRevision = 0;
const refreshed = new Map<string, number>();
const refreshing = new Set<string>();
const ready = (async () => {
  const saved = await readRenamedStorage(chrome.storage.local, { tally: "tracker" });
  if (saved.tally) stored = saved.tally as Stored;
  const session = await readRenamedStorage(chrome.storage.session, {
    tallyTabs: "trackerTabs",
    tallyAnalyses: "trackerAnalyses",
  });
  tabs = (session.tallyTabs as Record<string, TabState> | undefined) ?? {};
  analyses = (session.tallyAnalyses as Record<string, AnalysisOperation> | undefined) ?? {};
})();
let transaction: Promise<unknown> = ready;
function serial<T>(work: () => Promise<T>): Promise<T> {
  const result = transaction.then(work);
  transaction = result.catch(() => undefined);
  return result;
}
function tabState(tabId: number): TabState {
  const state = (tabs[tabId] ??= {
    enabled: stored.enabled,
    origin: stored.origin,
    error: "",
    pending: 0,
    analysisBusy: false,
    analysisError: "",
    events: [],
  });
  state.enabled = stored.enabled;
  state.origin = stored.origin;
  state.delivery = deliveries.latest;
  state.pending = stored.queue.filter((item) => item.tabId === tabId && !item.failure).length;
  state.failedVisits = stored.queue.flatMap((item) =>
    item.failure
      ? [
          {
            requestId: item.visit.request_id,
            role: item.visit.role,
            company: item.visit.company,
            observedAt: item.visit.observed_at,
            error: item.failure,
          },
        ]
      : [],
  );
  const job = state.result?.job;
  const operation = job ? analyses[jobKey(state.origin, job.id)] : undefined;
  state.analysisJobId = operation?.jobId;
  state.analysisBusy = operation?.busy ?? job?.analysis_status === "pending";
  state.analysisError =
    operation?.error || (job?.analysis_status === "failed" ? job.analysis_error : "");
  return state;
}
function event(state: TabState, message: string) {
  state.events.push({ at: new Date().toISOString(), message });
  state.events = state.events.slice(-40);
}
async function persist() {
  await chrome.storage.local.set({ tally: stored });
  await chrome.storage.session.set({ tallyTabs: tabs, tallyAnalyses: analyses });
}
function applyAnalysis(origin: string, job: Job) {
  for (const state of Object.values(tabs)) {
    if (state.origin !== origin || state.result?.job.id !== job.id) continue;
    state.result.job = {
      ...state.result.job,
      analyses: job.analyses,
      latest_analysis: job.latest_analysis,
      analysis_status: job.analysis_status,
      analysis_error: job.analysis_error,
      analysis_stale: job.analysis_stale,
    };
  }
}
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const attaching = new Map<number, Promise<void>>();
async function attachReader(tabId: number) {
  const existing = attaching.get(tabId);
  if (existing) return existing;
  const task = (async () => {
    const tab = await chrome.tabs.get(tabId);
    if (!/^https:\/\/(www\.)?zhipin\.com\/(web\/geek\/jobs|job_detail\/)/.test(tab.url ?? ""))
      throw new Error("请在 BOSS 岗位页打开侧栏。");
    try {
      const reply = await chrome.tabs.sendMessage(tabId, { type: "reader-ping" }, { frameId: 0 });
      if (reply?.ready) return;
    } catch {
      /* Existing tabs do not receive newly installed manifest scripts. */
    }
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content-loader.js"] });
    const reply = await chrome.tabs.sendMessage(tabId, { type: "reader-ping" }, { frameId: 0 });
    if (!reply?.ready) throw new Error("岗位读取脚本未能启动，请导出诊断。");
  })();
  attaching.set(tabId, task);
  try {
    await task;
  } finally {
    attaching.delete(tabId);
  }
}
let draining = false;
async function flush() {
  await ready;
  if (draining) return;
  draining = true;
  try {
    while (true) {
      const item = await serial(async () => stored.queue.find((entry) => !entry.failure));
      if (!item) break;
      try {
        const value = await request<VisitResult>(
          item.origin,
          "/api/jobs/browser-visits",
          item.visit,
        );
        await serial(async () => {
          stored.queue = stored.queue.filter(
            (entry) => entry.visit.request_id !== item.visit.request_id,
          );
          const state = tabState(item.tabId);
          if (state.viewId === item.visit.request_id) {
            state.result = value;
            state.error = "";
          }
          event(state, `已保存浏览记录：${item.visit.role}`);
          await persist();
        });
      } catch (error) {
        const permanent = error instanceof RequestError && error.permanent;
        await serial(async () => {
          const state = tabState(item.tabId);
          const message = errorText(error);
          if (permanent) item.failure = message;
          if (state.viewId === item.visit.request_id) state.error = message;
          event(state, `${permanent ? "保存失败，需手动处理" : "保存待重试"}：${message}`);
          await persist();
        });
        if (!permanent) break;
      }
    }
  } finally {
    draining = false;
  }
}

// Polling recovers persisted work after worker suspension without starting model calls.
async function refreshJob(origin: string, jobId: number, force = false) {
  const key = jobKey(origin, jobId);
  if (refreshing.has(key) || activeAnalyses.has(key) || updatingJobs.has(key)) return;
  if (!force && Date.now() - (refreshed.get(key) ?? 0) < 10000) return;
  refreshed.set(key, Date.now());
  refreshing.add(key);
  const revision = mutationRevision;
  try {
    const value = await request<VisitResult>(origin, `/api/jobs/${jobId}/browser-history`);
    const job = value.job;
    await serial(async () => {
      if (mutationRevision !== revision) return;
      for (const state of Object.values(tabs)) {
        if (state.origin === origin && state.result?.job.id === jobId) state.result = value;
      }
      const operation = analyses[key];
      if (operation) {
        operation.busy = job.analysis_status === "pending";
        if (operation.busy) operation.observedPending = true;
        const hasNewResult =
          job.latest_analysis && job.latest_analysis.id !== operation.previousAnalysisId;
        if (
          (job.analysis_status === "complete" && hasNewResult) ||
          (job.analysis_status === "failed" && operation.observedPending)
        ) {
          delete analyses[key];
        } else if (!operation.busy) {
          operation.error = "上次分析未确认完成，可手动重试。";
        }
      }
      await persist();
    });
  } catch (error) {
    // Background polling retains the last result; a requested refresh reports failure.
    if (force) throw error;
  } finally {
    refreshing.delete(key);
  }
}
async function refresh(tabId: number, force = false) {
  await ready;
  const state = tabState(tabId);
  if (state.result) await refreshJob(state.origin, state.result.job.id, force);
}
async function recoverAnalyses() {
  await ready;
  await Promise.all(Object.values(analyses).map(({ origin, jobId }) => refreshJob(origin, jobId)));
}
async function analyze(origin: string, jobId: number, requestId: string) {
  const key = jobKey(origin, jobId);
  activeAnalyses.add(key);
  try {
    const job = await request<Job>(origin, `/api/jobs/${jobId}/analysis`, {
      request_id: requestId,
    });
    await serial(async () => {
      if (analyses[key]?.requestId !== requestId) return;
      // A long analysis must not undo a status or notes edit made meanwhile.
      applyAnalysis(origin, job);
      if (job.analysis_status !== "pending") delete analyses[key];
      else analyses[key].observedPending = true;
      await persist();
    });
  } catch (error) {
    await serial(async () => {
      const operation = analyses[key];
      if (operation?.requestId !== requestId) return;
      operation.busy = false;
      operation.error = errorText(error);
      // Unknown server outcome: retain the request ID for an idempotent retry.
      await persist();
    });
  } finally {
    activeAnalyses.delete(key);
  }
}
async function updateJob(message: Extract<PanelCommand, { type: "update-job" }>): Promise<Reply> {
  const state = tabState(message.tabId);
  if (state.result?.job.id !== message.jobId || !state.snapshot)
    throw new Error("岗位已变化，请在当前岗位重新操作。");
  const origin = state.origin;
  const key = jobKey(origin, message.jobId);
  if (updatingJobs.has(key)) throw new Error("正在保存该岗位，请稍候。");
  const changes: { status?: Job["status"]; notes?: string; salary?: string } = {};
  if (message.status !== undefined) changes.status = message.status;
  if (message.notes !== undefined) changes.notes = message.notes;
  if (message.salary !== undefined) changes.salary = normalizeSalary(message.salary);
  if (!Object.keys(changes).length) throw new Error("没有需要保存的更改。");
  updatingJobs.add(key);
  mutationRevision++;
  try {
    const job = await request<Job>(origin, `/api/jobs/${message.jobId}`, changes, "PATCH");
    await serial(async () => {
      mutationRevision++;
      // PATCH may have completed before an analysis response: keep analysis fields intact.
      for (const tab of Object.values(tabs)) {
        if (tab.origin !== origin || !tab.result) continue;
        if (tab.result.job.id === job.id) {
          tab.result.job.status = job.status;
          tab.result.job.notes = job.notes;
          tab.result.job.salary = job.salary;
        }
        for (const related of tab.result.related) {
          if (related.id === job.id) related.status = job.status;
        }
      }
      await persist();
    });
    return { ok: true, state: tabState(message.tabId) };
  } finally {
    updatingJobs.delete(key);
  }
}
async function recordDeliveryContact(origin: string, jobId: number) {
  const key = jobKey(origin, jobId);
  if (updatingJobs.has(key)) throw new Error("该岗位有未完成的保存，请手动核对联系状态。");
  updatingJobs.add(key);
  mutationRevision++;
  try {
    await request<Job>(origin, `/api/jobs/${jobId}`, { status: "已联系" }, "PATCH");
    await serial(async () => {
      mutationRevision++;
      for (const state of Object.values(tabs)) {
        if (state.origin !== origin || !state.result) continue;
        if (state.result.job.id === jobId) state.result.job.status = "已联系";
        for (const related of state.result.related) {
          if (related.id === jobId) related.status = "已联系";
        }
      }
      await persist();
    });
  } finally {
    updatingJobs.delete(key);
  }
}
async function handle(
  message: PageMessage | PanelCommand,
  sender: chrome.runtime.MessageSender,
): Promise<Reply> {
  await ready;
  await deliveries.initialized();
  const fromPage = message.type === "observation" || message.type === "reading";
  const tabId = fromPage ? sender.tab?.id : message.tabId;
  if (tabId === undefined) throw new Error("未找到 BOSS 标签页。");
  if (!fromPage && sender.url && !sender.url.startsWith(chrome.runtime.getURL("popup.html")))
    throw new Error("该命令只能由扩展侧栏发起。");
  if (fromPage) {
    if (sender.frameId !== 0 || !/^https:\/\/(www\.)?zhipin\.com\//.test(sender.url ?? ""))
      throw new Error("不是 BOSS 岗位页面。");
    const tab = await chrome.tabs.get(tabId);
    if (!tab.active) return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "state") {
    await transaction;
    void refresh(tabId);
    return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "refresh") {
    await refresh(tabId, true);
    return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "attach") {
    try {
      await attachReader(tabId);
      await serial(async () => {
        event(tabState(tabId), "页面读取脚本已连接");
        await persist();
      });
    } catch (error) {
      await serial(async () => {
        const state = tabState(tabId);
        state.error = `读取脚本连接失败：${errorText(error)}`;
        event(state, state.error);
        await persist();
      });
    }
    return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "dismiss-delivery") {
    await deliveries.dismiss(message.deliveryId);
    return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "update-job") return updateJob(message);
  if (message.type === "send-greeting") {
    const state = tabState(tabId);
    if (!state.snapshot?.complete || !state.result || state.pending || state.error)
      throw new Error("请等待当前完整岗位保存后再发送。");
    if (state.result.job.id !== message.jobId)
      throw new Error("岗位已变化，请在当前岗位重新确认。");
    if (
      (["jobUrl", "title", "company", "contact"] as const).some(
        (field) => message.expected[field] !== state.snapshot?.[field],
      )
    )
      throw new Error("岗位或招聘者已变化，请重新确认收件人。");
    await deliveries.start({ ...message, origin: state.origin, snapshot: state.snapshot });
    return { ok: true, state: tabState(tabId) };
  }
  if (message.type === "analyze") {
    if (tabState(tabId).result?.job.id !== message.jobId)
      throw new Error("岗位已变化，请在当前岗位重新操作。");
    const [reading] = await chrome.scripting.executeScript({ target: { tabId }, func: extractJob });
    const live = reading?.result?.job;
    const saved = tabState(tabId).snapshot;
    if (
      !live?.complete ||
      !saved ||
      live.jobUrl !== saved.jobUrl ||
      textKey(live.jd) !== textKey(saved.jd)
    )
      throw new Error("岗位已变化，请等待当前详情保存后再分析。");
  }
  if (message.type === "configure") await request(localOrigin(message.origin), "/api/auth/me");
  const response = await serial(async () => {
    const state = tabState(tabId);
    switch (message.type) {
      case "reading":
        if (stored.enabled && message.error) {
          state.error = message.error;
          state.snapshot = undefined;
        }
        break;
      case "observation": {
        if (!stored.enabled) break;
        state.snapshot = message.snapshot;
        if (!message.snapshot.jobUrl) {
          state.result = undefined;
          state.error = "未确认独立岗位身份，仅预览，暂不保存。";
          break;
        }
        if (state.viewId !== message.viewId) {
          state.viewId = message.viewId;
          state.result = undefined;
          state.error = "";
          const job = message.snapshot;
          stored.queue.push({
            tabId,
            origin: stored.origin,
            visit: {
              request_id: message.viewId,
              observed_at: job.capturedAt,
              source_url: job.jobUrl,
              company: job.company,
              role: job.title,
              city: job.city,
              salary: job.salary,
              contact: job.contact,
              raw_jd: job.jd,
            },
          });
          event(state, `看见岗位：${job.title}`);
        } else if (!stored.queue.some((item) => item.visit.request_id === state.viewId))
          state.error = "";
        break;
      }
      case "toggle":
        stored.enabled = message.enabled;
        break;
      case "configure": {
        const origin = localOrigin(message.origin);
        if (origin !== stored.origin) {
          if (
            stored.queue.length ||
            Object.values(analyses).some((item) => item.busy) ||
            updatingJobs.size ||
            deliveries.busy
          )
            throw new Error("请先完成待保存记录和分析，再切换拾记地址。");
          stored.origin = origin;
          tabs = {};
        }
        break;
      }
      case "analyze": {
        if (!state.snapshot?.complete || !state.result || state.pending || state.error)
          throw new Error("请等待当前完整岗位保存后再分析。");
        if (state.result.job.id !== message.jobId)
          throw new Error("岗位已变化，请在当前岗位重新操作。");
        if (state.analysisBusy) break;
        const id = message.jobId;
        const key = jobKey(state.origin, id);
        const requestId = analyses[key]?.requestId ?? crypto.randomUUID();
        analyses[key] = {
          origin: state.origin,
          jobId: id,
          requestId,
          busy: true,
          error: "",
          previousAnalysisId:
            analyses[key]?.previousAnalysisId ?? state.result.job.latest_analysis?.id,
          observedPending: analyses[key]?.observedPending,
        };
        mutationRevision++;
        refreshed.set(key, Date.now());
        event(state, "手动开始 AI 分析");
        await persist();
        void analyze(state.origin, id, requestId);
        break;
      }
      case "retry":
        state.error = "";
        break;
      case "retry-visit":
      case "discard-visit": {
        const item = stored.queue.find((entry) => entry.visit.request_id === message.requestId);
        if (!item?.failure) throw new Error("该失败记录已处理，请刷新侧栏。");
        if (message.type === "retry-visit") delete item.failure;
        else stored.queue = stored.queue.filter((entry) => entry !== item);
        const sourceState = tabs[item.tabId];
        if (sourceState?.viewId === item.visit.request_id) sourceState.error = "";
        event(
          state,
          `${message.type === "retry-visit" ? "重新保存" : "已丢弃未保存记录"}：${item.visit.role}`,
        );
        break;
      }
    }
    await persist();
    return { ok: true as const, state: tabState(tabId) };
  });
  if (
    message.type === "observation" ||
    message.type === "retry" ||
    message.type === "retry-visit" ||
    message.type === "configure"
  )
    void flush();
  return response;
}
chrome.runtime.onMessage.addListener((message: PageMessage | PanelCommand, sender, respond) => {
  void handle(message, sender).then(respond, (error) =>
    respond({ ok: false, error: errorText(error) }),
  );
  return true;
});
chrome.alarms.create("save-visits", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(() => {
  void flush();
  void recoverAnalyses();
});
void recoverAnalyses();
chrome.tabs.onRemoved.addListener((tabId) => {
  void serial(async () => {
    delete tabs[tabId];
    await persist();
  });
});
