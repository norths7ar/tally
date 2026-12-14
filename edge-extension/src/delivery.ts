import { extractJob, type JobSnapshot } from "./extract.js";
import { openJobChat, operateChat, type ChatTarget } from "./send-page.js";
import { deliveryActive, type DeliveryState } from "./send-contracts.js";
import { diagnoseChatPage } from "./diagnose-chat.js";
import { readRenamedStorage } from "./renamed-storage.js";

interface SendRequest {
  tabId: number;
  jobId: number;
  origin: string;
  requestId: string;
  text: string;
  snapshot: JobSnapshot;
  expected: ChatTarget;
}

const normalized = (text: string) => text.normalize("NFKC").replace(/\s+/g, " ").trim();
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const chatUrl = (url: string | undefined) =>
  /^https:\/\/(www\.)?zhipin\.com\/web\/geek\/chat(?:[/?#]|$)/.test(url ?? "");
const matchesTarget = (live: JobSnapshot, expected: ChatTarget) =>
  live.jobUrl === expected.jobUrl &&
  (["title", "company", "contact"] as const).every(
    (field) => normalized(live[field]) === normalized(expected[field]),
  );

// Restore only a child created in the foreground by the site. Selecting an
// existing/background tab is the user's choice, even if we own that tab.
async function watchPopupFocus(workTabId: number, windowId: number) {
  const [priorActive] = await chrome.tabs.query({ windowId, active: true });
  const activations: number[] = [];
  const foregroundPopups = new Set<number>();
  let restored = false;
  const created = (tab: chrome.tabs.Tab) => {
    if (
      tab.id !== undefined &&
      tab.openerTabId === workTabId &&
      tab.windowId === windowId &&
      tab.active
    )
      foregroundPopups.add(tab.id);
  };
  const activated = (info: chrome.tabs.OnActivatedInfo) => {
    if (info.windowId === windowId) activations.push(info.tabId);
  };
  chrome.tabs.onActivated.addListener(activated);
  chrome.tabs.onCreated.addListener(created);
  return {
    stop() {
      chrome.tabs.onActivated.removeListener(activated);
      chrome.tabs.onCreated.removeListener(created);
    },
    async restore(candidates: chrome.tabs.Tab[]) {
      if (restored || priorActive?.id === undefined || priorActive.id === workTabId) return;
      const popup = candidates.find(
        (tab) => tab.active && tab.id !== workTabId && tab.windowId === windowId,
      );
      if (
        popup?.id === undefined ||
        !foregroundPopups.has(popup.id) ||
        activations.some((id) => id !== popup.id) ||
        activations.length > 1
      )
        return;
      const revision = activations.length;
      try {
        const previous = await chrome.tabs.get(priorActive.id);
        const [active] = await chrome.tabs.query({ windowId, active: true });
        if (
          previous.id === undefined ||
          previous.windowId !== windowId ||
          active?.id !== popup.id ||
          activations.length !== revision
        )
          return;
        restored = true;
        await chrome.tabs.update(previous.id, { active: true });
      } catch {
        /* Closing or selecting tabs takes precedence over restoring popup focus. */
      }
    },
  };
}

/** A persisted, single-operation journal. Recovery reports uncertainty, never replays a click. */
export class DeliveryController {
  private journal: DeliveryState[] = [];
  private reserving = false;
  private readonly ready: Promise<void>;

  constructor(private readonly recordContact: (origin: string, jobId: number) => Promise<void>) {
    this.ready = this.restore();
  }

  private async restore() {
    const saved = await readRenamedStorage(chrome.storage.local, {
      tallyDeliveries: "trackerDeliveries",
    });
    this.journal = (saved.tallyDeliveries as DeliveryState[] | undefined) ?? [];
    for (const item of this.journal) {
      if (deliveryActive(item.phase)) {
        item.phase = "uncertain";
        item.message = "发送流程已中断，结果未确认；请在 BOSS 核对，不会自动重发。";
        item.updatedAt = new Date().toISOString();
      } else if (item.phase === "sent" && !item.statusRecorded) {
        item.message = "消息已发送，拾记联系状态未确认，请核对。";
      }
    }
    await this.persist();
  }

  async initialized() {
    await this.ready;
  }

  get latest(): DeliveryState | undefined {
    return this.journal.at(-1);
  }

  get busy(): boolean {
    return this.reserving || this.journal.some((item) => deliveryActive(item.phase));
  }

  async dismiss(id: string): Promise<void> {
    await this.ready;
    const item = this.journal.find((entry) => entry.id === id);
    if (!item || deliveryActive(item.phase) || item.dismissed) return;
    item.dismissed = true;
    try {
      await this.persist();
    } catch (error) {
      delete item.dismissed;
      throw error;
    }
  }

  private async persist() {
    await chrome.storage.local.set({ tallyDeliveries: this.journal });
  }

  private async change(item: DeliveryState, phase: DeliveryState["phase"], message: string) {
    // A subsequent outcome (including contact-save failure) needs its own notice.
    delete item.dismissed;
    item.phase = phase;
    item.message = message;
    item.updatedAt = new Date().toISOString();
    await this.persist();
  }

  private async captureFailure(item: DeliveryState) {
    const tabId = item.chatTabId ?? item.workTabId;
    if (tabId === undefined || !["failed", "uncertain"].includes(item.phase)) return;
    try {
      const frames = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: diagnoseChatPage,
      });
      if (this.latest?.id !== item.id) return;
      await chrome.storage.local.set({
        tallyLastDeliveryDiagnostic: {
          id: item.id,
          capturedAt: new Date().toISOString(),
          jobUrl: item.jobUrl,
          phase: item.phase,
          message: item.message,
          frames: frames.map((frame) => ({ frameId: frame.frameId, ...frame.result })),
        },
      });
    } catch {
      // A closed/replaced page must not change the already recorded send outcome.
    }
  }

  async start(input: SendRequest): Promise<void> {
    await this.ready;
    const text = input.text.trim();
    if (
      (["jobUrl", "title", "company", "contact"] as const).some(
        (field) => input.expected[field] !== input.snapshot[field],
      )
    )
      throw new Error("岗位或招聘者已变化，请重新确认收件人。");
    if (!text || text.length > 3000) throw new Error("招呼语需为 1–3000 个字符。");
    if (!input.requestId || input.requestId.length > 100)
      throw new Error("发送请求无效，请重新确认。");
    const repeated = this.journal.find((item) => item.id === input.requestId);
    if (repeated) {
      if (
        repeated.jobId !== input.jobId ||
        repeated.origin !== input.origin ||
        repeated.text !== text
      )
        throw new Error("发送请求内容已变化，请重新确认。");
      return;
    }
    if (this.busy) throw new Error("另一条消息正在发送，请等待结果。");
    if (
      this.journal.some(
        (item) =>
          item.origin === input.origin &&
          item.jobUrl === input.snapshot.jobUrl &&
          normalized(item.text) === normalized(text) &&
          (item.phase === "sent" || item.phase === "uncertain"),
      )
    )
      throw new Error("这条招呼语已发送或结果待核对，不会重复发送。");
    this.reserving = true;
    try {
      const tab = await chrome.tabs.get(input.tabId);
      if (!tab.active) throw new Error("请在当前岗位标签页确认发送。");
      const [reading] = await chrome.scripting.executeScript({
        target: { tabId: input.tabId },
        func: extractJob,
      });
      const live = reading?.result?.job;
      const expected = input.expected;
      if (
        !live?.complete ||
        !expected.jobUrl ||
        !expected.company ||
        !expected.contact ||
        !matchesTarget(live, expected)
      )
        throw new Error("岗位或招聘者已变化，请等待当前岗位更新后重新确认。");
      const item: DeliveryState = {
        id: input.requestId,
        jobId: input.jobId,
        origin: input.origin,
        jobUrl: expected.jobUrl,
        title: expected.title,
        company: expected.company,
        contact: expected.contact,
        text,
        sourceTabId: input.tabId,
        phase: "opening",
        message: "正在后台打开岗位…",
        updatedAt: new Date().toISOString(),
      };
      this.journal.push(item);
      this.journal = this.journal.slice(-100);
      // Persist before allowing any page action; a storage failure must not send.
      try {
        await this.persist();
      } catch (error) {
        this.journal = this.journal.filter((entry) => entry !== item);
        throw error;
      }
      void this.execute(item, tab.windowId);
    } finally {
      this.reserving = false;
    }
  }

  private async waitForWorkPage(tabId: number, expected: ChatTarget) {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status !== "loading") {
        let live: JobSnapshot | undefined;
        try {
          const [reading] = await chrome.scripting.executeScript({
            target: { tabId },
            func: extractJob,
          });
          live = reading?.result?.job;
        } catch {
          /* The detail document can still be replacing its initial frame. */
        }
        if (live?.complete) {
          if (!matchesTarget(live, expected))
            throw new Error("后台岗位与已确认的收件人不一致，未打开沟通入口。");
          return;
        }
      }
      await pause(300);
    }
    throw new Error("后台岗位未能完整加载，请查看工作页；未发送招呼语。");
  }

  private async execute(item: DeliveryState, windowId: number) {
    let sending = false;
    let focus: Awaited<ReturnType<typeof watchPopupFocus>> | undefined;
    try {
      const expected: ChatTarget = item;
      const work = await chrome.tabs.create({
        url: item.jobUrl,
        active: false,
        windowId,
        openerTabId: item.sourceTabId,
      });
      if (work.id === undefined) throw new Error("无法创建后台工作页。");
      const workTabId = work.id;
      item.workTabId = workTabId;
      await this.persist();
      await this.waitForWorkPage(workTabId, expected);
      const baseline = new Set((await chrome.tabs.query({})).map((tab) => tab.id));
      focus = await watchPopupFocus(workTabId, windowId);
      let entryResult: ReturnType<typeof openJobChat> | undefined;
      try {
        const [opened] = await chrome.scripting.executeScript({
          target: { tabId: workTabId },
          func: openJobChat,
          args: [expected],
        });
        entryResult = opened?.result;
      } catch {
        // The one entry click may navigate before executeScript replies. Never
        // click again: only a matching conversation in the work tab/its new child
        // can continue the already confirmed operation.
      }
      if (entryResult && !entryResult.clicked) {
        await this.change(
          item,
          "failed",
          entryResult.error || "未能打开当前岗位的沟通入口，未发送。",
        );
        return;
      }
      await this.change(item, "verifying", "正在核对会话中的岗位与招聘者…");
      // 用户实测（2026-12-09）：首次「立即沟通」可能打开详情页内的沟通弹窗，
      // 也可能跳转聊天页；「继续沟通」目前观察到似乎总是跳转，尚未完全确认。
      // 弹窗打开后，背景按钮也会变成「继续沟通」，但这不表示已进入聊天页。
      // 因此按实际 DOM 识别两种界面，不以首次/继续或按钮文案预判，亦不重复点击。
      const deadline = Date.now() + 20000;
      let explanation = "没有找到对应会话";
      while (Date.now() < deadline) {
        const candidates = (await chrome.tabs.query({})).filter(
          (tab) =>
            tab.id !== undefined &&
            (tab.id === workTabId || (!baseline.has(tab.id) && tab.openerTabId === workTabId)) &&
            (chatUrl(tab.url) || tab.url?.split(/[?#]/, 1)[0] === item.jobUrl),
        );
        await focus.restore(candidates);
        const verified: number[] = [];
        for (const tab of candidates) {
          if (tab.id === undefined) continue;
          try {
            const [inspection] = await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              func: operateChat,
              args: [{ action: "inspect", expected }],
            });
            if (inspection?.result?.outcome === "ready") verified.push(tab.id);
            else if (inspection?.result?.message) explanation = inspection.result.message;
          } catch {
            /* Navigation can replace the document before inspection finishes. */
          }
        }
        if (verified.length > 1) throw new Error("找到多个对应会话，未发送，请手动核对。");
        if (verified.length === 1) {
          item.chatTabId = verified[0];
          break;
        }
        await pause(300);
      }
      if (item.chatTabId === undefined) {
        await this.change(item, "failed", `${explanation}；未发送招呼语。`);
        return;
      }
      await this.change(item, "sending", "正在发送已确认的招呼语…");
      sending = true;
      const [sent] = await chrome.scripting.executeScript({
        target: { tabId: item.chatTabId },
        func: operateChat,
        args: [{ action: "send", expected, text: item.text }],
      });
      const result = sent?.result;
      if (result?.outcome !== "sent") {
        const phase =
          result?.outcome === "failed" ||
          result?.outcome === "not-sent" ||
          result?.outcome === "not-ready"
            ? "failed"
            : "uncertain";
        await this.change(
          item,
          phase,
          result?.message || "发送结果未确认，请在 BOSS 核对，不会自动重发。",
        );
        return;
      }
      await this.change(item, "sent", "消息已发送，正在记录联系状态…");
      try {
        await this.recordContact(item.origin, item.jobId);
        item.statusRecorded = true;
        await this.change(item, "sent", "已发送，并记录为已联系。");
      } catch {
        await this.change(
          item,
          "sent",
          "已发送，但拾记联系状态保存失败；请在拾记手动标记，不要重发消息。",
        );
      }
    } catch (error) {
      // Once the send script is dispatched, even a lost response may mean a sent message.
      const phase = sending ? "uncertain" : "failed";
      try {
        await this.change(
          item,
          phase,
          `${errorText(error)}${sending ? "；结果未确认，不会自动重发。" : "；已停止发送流程。"}`,
        );
      } catch {
        /* Durable prior phase remains non-replayable on worker recovery. */
      }
    } finally {
      focus?.stop();
      await this.captureFailure(item);
    }
  }
}
