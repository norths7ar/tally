import { extractJob, type JobSnapshot } from "./extract.js";
import type { PageMessage, Reply } from "./contracts.js";
import { snapshotKey, textKey } from "./snapshot.js";

// Manifest injection and the side panel's fallback injection can race on a new page.
// Keep one reader per document in the extension's isolated world.
const scope = globalThis as typeof globalThis & { tallyReaderStarted?: boolean };
if (!scope.tallyReaderStarted) {
  scope.tallyReaderStarted = true;
  startReader();
}

function startReader() {
  let candidate = "";
  let since = 0;
  let currentUrl = "";
  let currentJd = "";
  let viewId = "";
  let delivered = "";
  let lastMessage = "";
  let lastSent = 0;
  let busy = false;
  let enabled = true;
  let deliveredSnapshot: JobSnapshot | undefined;
  chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, respond) => {
    if (message.type !== "reader-ping") return;
    respond({ ready: true });
  });
  async function send(message: PageMessage): Promise<boolean> {
    const reply = (await chrome.runtime.sendMessage(message)) as Reply;
    if (!reply.ok) throw new Error(reply.error);
    enabled = reply.state.enabled;
    return enabled;
  }
  async function tick() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      if (!enabled) {
        const reply = (await chrome.runtime.sendMessage({ type: "reading", error: "" })) as Reply;
        if (reply.ok) enabled = reply.state.enabled;
        return;
      }
      const reading = extractJob();
      if (!reading.job) {
        candidate = "";
        if (lastMessage !== reading.error || Date.now() - lastSent > 15000) {
          await send({ type: "reading", error: reading.error });
          lastMessage = reading.error;
          lastSent = Date.now();
        }
        return;
      }
      const snapshot = reading.job;
      const key = snapshotKey(snapshot);
      if (key === delivered && deliveredSnapshot) {
        candidate = key;
        if (lastMessage || Date.now() - lastSent >= 15000) {
          await send({ type: "observation", viewId, snapshot: deliveredSnapshot });
          lastMessage = "";
          lastSent = Date.now();
        }
        return;
      }
      if (candidate !== key) {
        candidate = key;
        since = Date.now();
        await send({ type: "reading", error: "岗位切换中，等待详情稳定…" });
        lastMessage = "岗位切换中，等待详情稳定…";
        return;
      }
      if (Date.now() - since < 1000) return;
      if (currentUrl !== snapshot.jobUrl || currentJd !== textKey(snapshot.jd)) {
        currentUrl = snapshot.jobUrl;
        currentJd = textKey(snapshot.jd);
        viewId = crypto.randomUUID();
        delivered = "";
      }
      if (await send({ type: "observation", viewId, snapshot })) {
        delivered = key;
        deliveredSnapshot = snapshot;
        lastMessage = "";
        lastSent = Date.now();
      }
    } catch (error) {
      console.debug("[拾记 follow]", error instanceof Error ? error.message : error);
    } finally {
      busy = false;
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void tick();
  });
  window.setInterval(() => void tick(), 700);
  void tick();
}
