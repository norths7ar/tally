// Serialized into the page. Collect DOM evidence only; never read application state or storage.
export function diagnosePage() {
  const pageUrl = `${location.origin}${location.pathname}`;
  if (!/^(www\.)?zhipin\.com$/.test(location.hostname)) return { pageUrl, skipped: "非 BOSS 框架" };
  if (!/^\/(web\/geek\/jobs\/?|job_detail\/[^/]+\.html)$/.test(location.pathname))
    return { pageUrl, skipped: "非岗位页面，仅记录框架地址" };
  const visible = (node: Element) =>
    node.getClientRects().length > 0 &&
    getComputedStyle(node).display !== "none" &&
    getComputedStyle(node).visibility !== "hidden";
  const describe = (node: Element) => ({
    tag: node.tagName.toLowerCase(),
    class: node.getAttribute("class") ?? "",
    visible: visible(node),
  });
  const selectors = [
    ".job-detail-box",
    ".job-detail-container",
    ".job-detail",
    ".job-detail-body > .desc",
    ".job-box",
    ".job-sec-text",
    ".job-description .text",
    ".job-description",
    ".job-name",
    ".job-title",
    ".job-card-box",
    ".job-card-wrap",
    ".job-detail-loading",
    ".zp-more-info-layer-wrapper",
    ".zp-hide-salary",
  ];
  const matches = selectors.map((selector) => ({
    selector,
    total: document.querySelectorAll(selector).length,
    visible: Array.from(document.querySelectorAll(selector)).filter(visible).length,
  }));
  const candidates = new Set<Element>(
    document.querySelectorAll(".job-detail-box, .job-banner, .job-card-wrap.active"),
  );
  // Exact section headings locate unfamiliar layouts without copying the entire page.
  for (const node of document.querySelectorAll("h1,h2,h3,h4,div,span,p")) {
    if (node.children.length || !visible(node)) continue;
    if (!/^(职位描述|岗位描述|岗位职责|任职要求)[：:]?$/.test(node.textContent?.trim() ?? ""))
      continue;
    let parent = node.parentElement;
    for (let depth = 0; parent && depth < 3; depth++, parent = parent.parentElement) {
      if (parent === document.body || parent === document.documentElement) break;
      if ((parent.textContent?.length ?? 0) > 60000) break;
      candidates.add(parent);
    }
  }
  for (const node of document.querySelectorAll(
    '[class*="job-detail"], [class*="job-description"], [class*="job-sec"], [class*="job-content"]',
  )) {
    if (visible(node) && (node.textContent?.length ?? 0) <= 60000) candidates.add(node);
  }
  const excluded =
    "script,style,noscript,iframe,input,textarea,select,button,[contenteditable]," +
    '[class*="chat-container"],[class*="message"],[class*="dialog"],[class*="login"],[class*="user-info"]';
  const jobPath = (value: string): string => {
    try {
      const url = new URL(value, location.href);
      return /^(www\.)?zhipin\.com$/.test(url.hostname) &&
        /^\/job_detail\/[\w~-]+\.html$/.test(url.pathname)
        ? `https://www.zhipin.com${url.pathname}`
        : "";
    } catch {
      return "";
    }
  };
  const snippets = Array.from(candidates)
    .slice(0, 12)
    .map((node) => {
      const clone = node.cloneNode(true) as Element;
      const originals = [node, ...node.querySelectorAll("*")];
      const copies = [clone, ...clone.querySelectorAll("*")];
      // Preserve only layout visibility needed to reproduce visible-text extraction.
      // Original inline CSS and page styles may contain URLs and are not exported.
      copies.forEach((child, index) => {
        const original = originals[index];
        if (!original) return;
        const style = getComputedStyle(original);
        const href = jobPath(original.getAttribute("href") ?? "");
        const ka = original.getAttribute("ka") ?? "";
        for (const attribute of Array.from(child.attributes)) {
          if (!["class", "role", "aria-selected"].includes(attribute.name))
            child.removeAttribute(attribute.name);
        }
        if (href) child.setAttribute("href", href);
        if (/^(cpc_job_list_chat_|popjob_interest_tosign_)[\w~-]+$/.test(ka))
          child.setAttribute("ka", ka);
        child.setAttribute("style", `display:${style.display};visibility:${style.visibility}`);
      });
      clone.querySelectorAll(excluded).forEach((child) => child.remove());
      const html = clone.outerHTML;
      return { ...describe(node), html: html.slice(0, 40000), truncated: html.length > 40000 };
    });
  return {
    pageUrl,
    readyState: document.readyState,
    matches,
    loading: !!Array.from(document.querySelectorAll(".job-detail-loading")).find(visible),
    incomplete: !!Array.from(document.querySelectorAll(".zp-more-info-layer-wrapper")).find(
      visible,
    ),
    jobLinks: Array.from(
      document.querySelectorAll(".job-detail-box a[href], .job-card-wrap.active a[href]"),
    )
      .map((node) => {
        const url = new URL(node.getAttribute("href") ?? "", location.href);
        return { ...describe(node), path: `${url.origin}${url.pathname}` };
      })
      .filter((node) => node.path.includes("/job_detail/")),
    resources: Array.from(
      new Set(
        performance
          .getEntriesByType("resource")
          .map((entry) => {
            const url = new URL(entry.name, location.href);
            return /\/wapi\/.*job|\.(woff2?|ttf|otf)$/i.test(url.pathname)
              ? `${url.origin}${url.pathname}`
              : "";
          })
          .filter(Boolean),
      ),
    ).slice(-40),
    salaryFont: Array.from(document.querySelectorAll(".job-detail-box .job-salary")).map(
      (node) => ({
        text: node.textContent,
        family: getComputedStyle(node).fontFamily,
      }),
    ),
    frames: Array.from(document.querySelectorAll("iframe")).map((frame) => {
      let source = "";
      try {
        const url = new URL(frame.getAttribute("src") ?? "", location.href);
        source = `${url.origin}${url.pathname}`;
      } catch {
        /* Invalid or non-URL frame source. */
      }
      return { ...describe(frame), source };
    }),
    // Structural overview has no text or data attributes, including when no heading matched.
    structure: Array.from(document.querySelectorAll("body *"))
      .filter((node) => !node.closest(excluded) && visible(node))
      .slice(0, 600)
      .map((node) => ({
        ...describe(node),
        parentClass: node.parentElement?.getAttribute("class") ?? "",
      })),
    snippets,
  };
}
