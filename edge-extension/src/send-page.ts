export interface ChatTarget {
  jobUrl: string;
  title: string;
  company: string;
  contact: string;
}

export interface ChatPageResult {
  outcome: "ready" | "not-ready" | "sent" | "failed" | "uncertain" | "not-sent";
  message: string;
}

// Each exported function is serialized by executeScript. Keep its runtime helpers inside it.
export function openJobChat(expected: ChatTarget): { clicked: boolean; error?: string } {
  const visible = (node: Element): node is HTMLElement =>
    node instanceof HTMLElement &&
    node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== "hidden" &&
    getComputedStyle(node).display !== "none";
  const normalize = (value: string) => value.replace(/\s+/g, "").trim();
  const same = (value: string, target: string) =>
    Boolean(target.trim()) && normalize(value) === normalize(target);
  const unique = (scope: ParentNode, selector: string) => {
    const nodes = [...scope.querySelectorAll(selector)].filter(visible);
    return nodes.length === 1 ? nodes[0] : undefined;
  };
  if (location.protocol !== "https:" || !/^(www\.)?zhipin\.com$/.test(location.hostname))
    return { clicked: false, error: "请在 BOSS 岗位页操作。" };
  const expectedUrl = new URL(expected.jobUrl);
  if (
    expectedUrl.origin !== "https://www.zhipin.com" ||
    !/^\/job_detail\/[\w~-]+\.html$/.test(expectedUrl.pathname)
  )
    return { clicked: false, error: "岗位链接无效。" };
  const detailPage = /^\/job_detail\/[\w~-]+\.html$/.test(location.pathname);
  let entry: HTMLElement | undefined;
  let header: HTMLElement | undefined;
  let root: HTMLElement | undefined;
  if (detailPage) {
    if (location.pathname !== expectedUrl.pathname)
      return { clicked: false, error: "岗位已切换，未打开会话。" };
    header = unique(document, ".job-banner");
    entry = header ? unique(header, ".btn-startchat") : undefined;
    for (const selector of [
      ".job-detail-box",
      ".job-detail-container",
      ".job-detail",
      ".job-box",
    ]) {
      root = unique(document, selector);
      if (root?.querySelector(".job-sec-text, .job-detail-body > .desc")) break;
      root = undefined;
    }
  } else if (/^\/web\/geek\/jobs\/?$/.test(location.pathname)) {
    root = unique(document, ".job-detail-box");
    header = root;
    const id = expectedUrl.pathname.slice("/job_detail/".length, -".html".length);
    entry = root ? unique(root, `.op-btn-chat[ka="cpc_job_list_chat_${id}"]`) : undefined;
  }
  if (!entry || !root || !header || !/^(立即沟通|继续沟通)$/.test(entry.innerText.trim()))
    return { clicked: false, error: "未找到当前岗位唯一的沟通入口。" };
  const title = unique(header, ".job-header-info .job-name, .name h1");
  const recruiter = unique(root, ".job-boss-info .name, .boss-info .name");
  const contact = recruiter
    ? [...recruiter.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? "")
        .join("")
        .trim()
    : "";
  const company = unique(root, ".boss-info-attr")?.innerText.split("·")[0]?.trim() ?? "";
  if (
    !same(title?.innerText ?? "", expected.title) ||
    !same(contact, expected.contact) ||
    !same(company, expected.company)
  )
    return { clicked: false, error: "岗位或招聘者信息已变化，未打开会话。" };
  if (entry.matches(".disabled, [aria-disabled='true']"))
    return { clicked: false, error: "当前岗位不可沟通。" };
  entry.click();
  return { clicked: true };
}

export async function operateChat(command: {
  action: "inspect" | "send";
  expected: ChatTarget;
  text?: string;
}): Promise<ChatPageResult> {
  const result = (outcome: ChatPageResult["outcome"], message: string): ChatPageResult => ({
    outcome,
    message,
  });
  const visible = (node: Element): node is HTMLElement =>
    node instanceof HTMLElement &&
    node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== "hidden" &&
    getComputedStyle(node).display !== "none";
  const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
  const sameIdentity = (value: string, target: string) =>
    Boolean(target.trim()) && value.replace(/\s+/g, "") === target.replace(/\s+/g, "");
  const unique = (scope: ParentNode, selector: string) => {
    const nodes = [...scope.querySelectorAll(selector)].filter(visible);
    return nodes.length === 1 ? nodes[0] : undefined;
  };
  interface ChatSurface {
    kind: "conversation" | "popup";
    root: HTMLElement;
    editor: HTMLElement;
    send: HTMLElement;
    list: HTMLElement;
    disabledSelector: string;
    receipt: { item: string; text: string; success: string };
  }
  type ChatRead = ChatSurface | { error: string };
  const readControls = (
    root: HTMLElement,
    kind: ChatSurface["kind"],
    selectors: {
      editor: string;
      send: string;
      list: string;
      disabled: string;
      receipt: ChatSurface["receipt"];
    },
  ): ChatRead => {
    const editor = unique(root, selectors.editor);
    const send = unique(root, selectors.send);
    const list = unique(root, selectors.list);
    if (
      !editor ||
      !send ||
      !list ||
      editor.matches(":disabled, [readonly], [aria-disabled='true']")
    )
      return { error: "会话输入或消息区域尚未就绪。" };
    return {
      kind,
      root,
      editor,
      send,
      list,
      disabledSelector: selectors.disabled,
      receipt: selectors.receipt,
    };
  };
  const readConversation = (root: HTMLElement): ChatRead => {
    const selected = unique(document, ".chat-user .friend-content.selected");
    const name = unique(root, ".user-info-wrap .name-text");
    const position = unique(root, ".chat-position-content .position-name");
    const selectedName = selected ? unique(selected, ".title-box .name-text") : undefined;
    const nameBox = selected ? unique(selected, ".title-box .name-box") : undefined;
    const company = nameBox
      ? [...nameBox.children].filter((node) => node.tagName === "SPAN")[1]
      : undefined;
    if (
      !sameIdentity(name?.innerText ?? "", command.expected.contact) ||
      !sameIdentity(selectedName?.innerText ?? "", command.expected.contact) ||
      !sameIdentity(position?.innerText ?? "", command.expected.title) ||
      !sameIdentity(
        company instanceof HTMLElement ? company.innerText : "",
        command.expected.company,
      )
    )
      return { error: "当前会话与已确认的公司、岗位或招聘者不一致。" };
    return readControls(root, "conversation", {
      editor: '#chat-input[contenteditable="true"], textarea.input-area',
      send: 'button[type="send"]',
      list: ".chat-message .im-list",
      disabled: ":disabled, .disabled, [aria-disabled='true']",
      receipt: {
        item: ".message-item.item-myself",
        text: ".text-content",
        success: ".message-status.status-delivery, .message-status.status-read",
      },
    });
  };
  const readPopup = (root: HTMLElement): ChatRead => {
    const jobUrl = new URL(command.expected.jobUrl);
    const header = unique(document, ".job-banner");
    const title = header ? unique(header, ".name h1") : undefined;
    const name = unique(root, ".startchat-title .boss-info .name");
    const company =
      unique(root, ".startchat-title .boss-info .position")?.innerText.split("·")[0]?.trim() ?? "";
    if (
      !/^\/job_detail\/[\w~-]+\.html$/.test(location.pathname) ||
      jobUrl.origin !== "https://www.zhipin.com" ||
      jobUrl.pathname !== location.pathname ||
      !sameIdentity(title?.innerText ?? "", command.expected.title) ||
      !sameIdentity(name?.innerText ?? "", command.expected.contact) ||
      !sameIdentity(company, command.expected.company)
    )
      return { error: "当前弹窗与已确认的公司、岗位或招聘者不一致。" };
    return readControls(root, "popup", {
      editor: "textarea.input-area",
      send: "div.send-message",
      list: "ul.message-list",
      disabled: ":disabled, .disable, [aria-disabled='true']",
      receipt: {
        item: ":scope > li.message-item",
        text: ":scope > p.text",
        success: ":scope > span.status.success",
      },
    });
  };
  const readChat = (): ChatRead => {
    const roots = [...document.querySelectorAll(".chat-conversation, .startchat-dialog")].filter(
      visible,
    );
    if (roots.length !== 1 || !roots[0])
      return { error: roots.length ? "页面存在多个会话，无法确定发送对象。" : "等待会话打开。" };
    const root = roots[0];
    return root.matches(".startchat-dialog") ? readPopup(root) : readConversation(root);
  };
  const sendDisabled = (surface: ChatSurface) => surface.send.matches(surface.disabledSelector);
  if (location.protocol !== "https:" || !/^(www\.)?zhipin\.com$/.test(location.hostname))
    return result("not-ready", "请在 BOSS 会话页操作。");
  const initial = readChat();
  if ("error" in initial) return result("not-ready", initial.error ?? "会话尚未就绪。");
  const editorText = (editor: HTMLElement) =>
    editor instanceof HTMLTextAreaElement ? editor.value : editor.innerText;
  const hasEmbeddedContent = (editor: HTMLElement) =>
    Boolean(
      editor.querySelector(
        "img, video, audio, canvas, svg, iframe, object, input, [contenteditable='false']",
      ),
    );
  if (normalize(editorText(initial.editor)) || hasEmbeddedContent(initial.editor))
    return result("not-ready", "BOSS 输入框已有草稿，未覆盖或发送。请先处理原有内容。");
  if (command.action === "inspect") return result("ready", "会话已核对。");
  const text = command.text?.trim();
  if (!text) return result("not-sent", "招呼语为空，未发送。");
  const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 100));
  const ownMessages = () => [...initial.list.querySelectorAll<HTMLElement>(initial.receipt.item)];
  const editor = initial.editor;
  editor.focus();
  if (editor instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    if (!setter) return result("not-sent", "无法填写消息输入框。");
    setter.call(editor, text);
  } else {
    editor.textContent = text;
  }
  editor.dispatchEvent(
    new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }),
  );
  const readyDeadline = Date.now() + 3000;
  while (Date.now() < readyDeadline) {
    const current = readChat();
    if ("error" in current || current.editor !== editor || current.list !== initial.list)
      return result("not-sent", "会话已变化，未点击发送。已填入的草稿请在 BOSS 中核对。");
    if (normalize(editorText(editor)) !== normalize(text) || hasEmbeddedContent(editor))
      return result("not-sent", "输入内容已变化，未点击发送。");
    if (!sendDisabled(current)) break;
    await pause();
  }
  const prepared = readChat();
  if (
    "error" in prepared ||
    prepared.editor !== editor ||
    prepared.list !== initial.list ||
    normalize(editorText(editor)) !== normalize(text) ||
    hasEmbeddedContent(editor) ||
    sendDisabled(prepared)
  )
    return result("not-sent", "发送按钮尚不可用，内容已留在 BOSS 输入框。未点击发送。");
  // No await between final identity/content checks and the one permitted send click.
  const baseline = new Set(ownMessages());
  const lastBefore = [...baseline].at(-1);
  prepared.send.click();
  const confirmDeadline = Date.now() + 15000;
  while (Date.now() < confirmDeadline) {
    const current = readChat();
    if ("error" in current || current.root !== initial.root || current.list !== initial.list)
      return result("uncertain", "已点击发送，但会话已变化，请在 BOSS 核对；不会自动重发。");
    const candidates = ownMessages().filter(
      (node) =>
        !baseline.has(node) &&
        (!lastBefore ||
          (lastBefore.isConnected &&
            Boolean(
              lastBefore.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING,
            ))) &&
        normalize(node.querySelector<HTMLElement>(initial.receipt.text)?.innerText ?? "") ===
          normalize(text),
    );
    if (candidates.length === 1) {
      const message = candidates[0];
      if (
        message?.matches(".send-fail, .send-error, .message-fail") ||
        message?.querySelector(
          ".status-fail, .status-error, .send-fail, .send-error, .message-fail",
        )
      )
        return result("failed", "BOSS 显示消息发送失败，请在会话中处理；不会自动重发。");
      if (
        message?.querySelector(initial.receipt.success) &&
        !message.matches(".sending") &&
        !message.querySelector(".sending, .status-sending")
      )
        return result("sent", "招呼语已发送。");
    }
    await pause();
  }
  return result("uncertain", "已点击发送，但未确认送达，请在 BOSS 核对；不会自动重发。");
}
