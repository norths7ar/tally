// Read-only, serialized into each frame. Do not copy messages, drafts, URLs with
// query parameters, application state, storage, or arbitrary DOM attributes.
export function diagnoseChatPage() {
  const pageUrl = `${location.origin}${location.pathname}`;
  if (!/^(www\.)?zhipin\.com$/.test(location.hostname)) return { skipped: "非 BOSS 框架" };
  const visible = (node: Element) =>
    node.getClientRects().length > 0 &&
    getComputedStyle(node).display !== "none" &&
    getComputedStyle(node).visibility !== "hidden";
  const selectors = {
    conversation: ".chat-message .im-list, .chat-record, .startchat-dialog .message-list",
    header:
      ".chat-user, .user-info-wrap, .chat-position-content, .startchat-title, .chat-title, .chat-header",
    editor: '#chat-input, textarea.input-area, [contenteditable="true"]',
    send: 'button[type="send"], .startchat-dialog .send-message',
    entry: ".btn-startchat, .greet-boss-dialog",
  };
  const matches = Object.entries(selectors).map(([kind, selector]) => ({
    kind,
    selector,
    total: document.querySelectorAll(selector).length,
    visible: [...document.querySelectorAll(selector)].filter(visible).length,
  }));
  const privateRegion =
    "input, textarea, [contenteditable], .im-list, .chat-record, .dialog-con, .message-list, .message-item, .last-msg";
  const identitySelectors = [
    ".chat-user .name-text",
    ".chat-user .base-title",
    ".chat-user .title-box",
    ".user-info-wrap .name-text",
    ".user-info-wrap .base-title",
    ".chat-position-content .position-name",
    ".startchat-title .boss-info .name",
    ".startchat-title .boss-info .position",
  ];
  const identity = identitySelectors.flatMap((selector) =>
    [...document.querySelectorAll(selector)].filter(visible).flatMap((node) => {
      if (node.closest(privateRegion) || node.querySelector(privateRegion)) return [];
      const text = (node as HTMLElement).innerText.trim();
      return text && text.length <= 200 ? [{ selector, text }] : [];
    }),
  );
  const nodes = [...document.querySelectorAll("body *")].filter(
    (node) => !node.closest("script, style, noscript, svg"),
  );
  const indexes = new Map(nodes.map((node, index) => [node, index]));
  // No textContent/innerHTML/value: even unfamiliar message layouts stay private.
  const structure = nodes.slice(0, 6000).map((node, index) => ({
    index,
    parent: node.parentElement ? (indexes.get(node.parentElement) ?? -1) : -1,
    tag: node.tagName.toLowerCase(),
    class: node.getAttribute("class") ?? "",
    knownId: node.id === "chat-input" ? node.id : undefined,
    role: node.getAttribute("role"),
    type:
      node.tagName === "BUTTON" || node.tagName === "INPUT" ? node.getAttribute("type") : undefined,
    editable: node.getAttribute("contenteditable"),
    disabled: node.matches(":disabled, .disable, .disabled, [aria-disabled='true']"),
    visible: visible(node),
  }));
  return { pageUrl, matches, identity, structure, truncated: nodes.length > structure.length };
}
