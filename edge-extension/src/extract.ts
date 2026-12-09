export interface JobSnapshot {
  title: string;
  company: string;
  contact: string;
  city: string;
  salary: string;
  requirements: string;
  jd: string;
  jobUrl: string;
  pageUrl: string;
  capturedAt: string;
  selector: string;
  warnings: string[];
  complete: boolean;
}

// Serialized by executeScript: keep every runtime dependency inside this function.
export function extractJob(): { job: JobSnapshot; error?: never } | { error: string; job?: never } {
  try {
    if (!/^(www\.)?zhipin\.com$/.test(location.hostname))
      throw new Error("请在 BOSS 直聘的岗位页面使用。");
    const visible = (element: Element): element is HTMLElement =>
      element instanceof HTMLElement &&
      element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility !== "hidden" &&
      getComputedStyle(element).display !== "none";
    // innerText follows rendered visibility, unlike textContent which includes the
    // invisible anti-copy spans embedded in BOSS's description paragraphs.
    const text = (element: HTMLElement | undefined): string =>
      (element?.innerText ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/[ \t]+\n/g, "\n")
        .trim();
    const first = (scope: ParentNode, selectors: string[]): HTMLElement | undefined => {
      for (const selector of selectors) {
        const element = Array.from(scope.querySelectorAll(selector)).find(visible);
        if (element) return element;
      }
    };
    const jdSelectors = [".job-detail-body > .desc", ".job-sec-text", ".job-description .text"];
    const roots = [".job-detail-box", ".job-detail-container", ".job-detail", ".job-box"];
    let root: HTMLElement | undefined;
    let selectedSelector = "";
    for (const selector of roots) {
      const candidates = Array.from(document.querySelectorAll(selector)).filter(visible);
      const withJd = candidates.filter((candidate) => first(candidate, jdSelectors));
      if (withJd.length > 1) throw new Error("页面存在多份岗位详情，请打开单个岗位后重试。");
      if (withJd.length === 1) {
        root = withJd[0];
        selectedSelector = selector;
        break;
      }
    }
    if (!root) throw new Error("没有找到岗位正文。请先点开一个岗位，等详情加载后再读取。");
    if (first(root, [".job-detail-loading"])) throw new Error("正在加载岗位，等待右侧详情更新。");

    const isDetailPage = /^\/job_detail\/[\w~-]+\.html$/.test(location.pathname);
    const header = (isDetailPage ? first(document, [".job-banner"]) : undefined) ?? root;
    const title = text(
      first(header, [".job-header-info .job-name", ".name h1", "h1", ".job-name"]),
    );
    const jd = text(first(root, jdSelectors));
    if (!title || !jd) throw new Error("尚未读到岗位标题和 JD，请等待页面加载后重试。");

    const canonicalUrl = (href: string): string => {
      const url = new URL(href, location.href);
      return url.protocol === "https:" &&
        /^(www\.)?zhipin\.com$/.test(url.hostname) &&
        /^\/job_detail\/[\w~-]+\.html$/.test(url.pathname)
        ? `https://www.zhipin.com${url.pathname}`
        : "";
    };
    const jobLinks = (scope: ParentNode): string[] => [
      ...new Set(
        Array.from(scope.querySelectorAll<HTMLAnchorElement>('a[href*="/job_detail/"]'))
          .map((link) => canonicalUrl(link.href))
          .filter(Boolean),
      ),
    ];
    const listDetailUrl = (): string => {
      // The pane owns its identity. Its selected list card may already be B
      // while the pane still contains A, even when both titles are identical.
      const detailLinks = jobLinks(root);
      if (detailLinks.length > 1) throw new Error("详情含多个岗位链接，暂不能确认当前岗位。");
      if (detailLinks[0]) return detailLinks[0];
      const operationIds = ["cpc_job_list_chat_", "popjob_interest_tosign_"].map((prefix) =>
        Array.from(root.querySelectorAll("[ka]"))
          .map((node) => node.getAttribute("ka") ?? "")
          .filter((value) => value.startsWith(prefix))
          .map((value) => value.slice(prefix.length)),
      );
      const [chatIds, interestIds] = operationIds;
      const id = chatIds?.[0];
      if (id && chatIds?.length === 1 && interestIds?.length === 1 && interestIds[0] === id)
        return canonicalUrl(`/job_detail/${id}.html`);
      return "";
    };
    // Standalone details are identified by their URL, not by links to other jobs
    // in their recommendation/company sections.
    const jobUrl = isDetailPage ? canonicalUrl(location.href) : listDetailUrl();
    const listScope = isDetailPage ? undefined : document;
    const wrappers = Array.from(listScope?.querySelectorAll(".job-card-wrap") ?? []).filter(
      visible,
    );
    const cards = wrappers.length
      ? wrappers
      : Array.from(listScope?.querySelectorAll(".job-card-box") ?? []).filter(visible);
    const activeCards = cards.filter((card) =>
      card.matches(".active, .selected, [aria-selected='true']"),
    );
    const card = activeCards.length === 1 ? activeCards[0] : undefined;
    if (!isDetailPage && activeCards.length && jobUrl) {
      const selectedLinks = card ? jobLinks(card) : [];
      const selectedTitle = text(card ? first(card, [".job-name"]) : undefined);
      if (
        activeCards.length !== 1 ||
        selectedLinks.length !== 1 ||
        selectedLinks[0] !== jobUrl ||
        selectedTitle !== title
      )
        throw new Error("正在切换岗位，等待右侧详情更新。");
    }

    // Only accept a unique, pixel-identical digit in the already loaded font.
    // Different glyphs, missing fonts or partial matches leave the text unreadable.
    const decodeSalary = (value: string, element: HTMLElement | undefined): string => {
      if (!element || !/[\uE000-\uF8FF]/u.test(value)) return value;
      try {
        const style = getComputedStyle(element);
        const font = `${style.fontStyle} ${style.fontWeight} 32px ${style.fontFamily}`;
        if (document.fonts.status !== "loaded" || !document.fonts.check(font, value + "0123456789"))
          return value;
        const canvas = document.createElement("canvas");
        canvas.width = 96;
        canvas.height = 64;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return value;
        context.font = font;
        const glyph = (character: string) => {
          context.clearRect(0, 0, canvas.width, canvas.height);
          const metrics = context.measureText(character);
          if (
            metrics.actualBoundingBoxLeft > 16 ||
            metrics.actualBoundingBoxRight > 80 ||
            metrics.actualBoundingBoxAscent > 48 ||
            metrics.actualBoundingBoxDescent > 16
          )
            return undefined;
          context.fillText(character, 16, 48);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          return pixels.some((byte) => byte !== 0) ? { width: metrics.width, pixels } : undefined;
        };
        const digits = Array.from("0123456789", (digit) => ({ digit, glyph: glyph(digit) }));
        const mapping = new Map<string, string>();
        for (const character of new Set(value.match(/[\uE000-\uF8FF]/gu))) {
          const encoded = glyph(character);
          if (!encoded) return value;
          const matches = digits.filter(
            ({ glyph: digit }) =>
              digit &&
              digit.width === encoded.width &&
              digit.pixels.every((byte, index) => byte === encoded.pixels[index]),
          );
          const match = matches[0];
          if (matches.length !== 1 || !match) return value;
          mapping.set(character, match.digit);
        }
        return Array.from(value, (character) => mapping.get(character) ?? character).join("");
      } catch {
        return value;
      }
    };
    const salaryElement = first(header, [".salary", ".job-salary"]);
    const rawSalary = decodeSalary(text(salaryElement), salaryElement);
    const salaryHidden = !!first(header, [".zp-hide-salary"]);
    const salaryEncoded = /[\uE000-\uF8FF]/u.test(rawSalary);
    const salary =
      salaryHidden || salaryEncoded || !/(?:\d|面议)/u.test(rawSalary) ? "" : rawSalary;
    const city = text(
      first(header, [".job-header-info .tag-list > li:first-child", ".text-city", ".job-area"]),
    );
    const requirements = text(
      first(header, [".job-header-info .tag-list", ".job-text", ".info-primary p"]),
    );
    const cleanCompany = (value: string) =>
      value.replace(/^\s*(?:公司名称|企业名称)\s*[:：]?\s*/, "").trim();
    let company = cleanCompany(text(first(root, [".boss-info-attr"])).split("·")[0] ?? "");
    if (!company) company = cleanCompany(text(first(root, [".company-name", ".company-info a"])));
    if (!company && isDetailPage)
      company = cleanCompany(
        text(first(document, [".sider-company .company-info a", ".sider-company .company-name"])),
      );
    if (!company && card && jobUrl)
      company = cleanCompany(text(first(card, [".company-name", ".boss-info .boss-name"])));
    let contact = text(first(root, [".boss-info .name", ".recruiter-name"]));
    const recruiter = first(root, [".job-boss-info .name"]);
    if (recruiter)
      contact = Array.from(recruiter.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent ?? "")
        .join("")
        .trim();
    const complete = !first(root, [".zp-more-info-layer-wrapper"]);
    const warnings: string[] = [];
    if (!complete) warnings.push("未登录，页面仅展示部分 JD；登录并显示完整内容后才能分析");
    if (salaryHidden) warnings.push("页面未公开薪资，暂不保存该字段");
    else if (salaryEncoded) warnings.push("薪资使用字体编码，暂不保存不可读值");
    else if (!salary) warnings.push("未识别薪资");
    for (const [label, value] of [
      ["公司", company],
      ["城市", city],
      ["独立岗位链接", jobUrl],
    ])
      if (!value) warnings.push(`未识别${label}`);
    return {
      job: {
        title,
        company,
        contact,
        city,
        salary,
        requirements,
        jd,
        jobUrl,
        complete,
        pageUrl: `${location.origin}${location.pathname}`,
        capturedAt: new Date().toISOString(),
        selector: selectedSelector,
        warnings,
      },
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "读取岗位失败" };
  }
}
