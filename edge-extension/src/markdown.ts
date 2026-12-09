import { marked, type Token, type Tokens } from "marked";

// Render the parser's tokens as DOM, never model-provided HTML. Images remain
// text so reading an analysis cannot silently contact a third-party server.
function appendTokens(parent: HTMLElement, tokens: Token[]) {
  for (const token of tokens) appendToken(parent, token);
}

function appendToken(parent: HTMLElement, token: Token) {
  const container = (tag: string, children: Token[]) => {
    const node = document.createElement(tag);
    appendTokens(node, children);
    parent.append(node);
    return node;
  };
  switch (token.type) {
    case "space":
    case "def":
      return;
    case "heading": {
      const heading = token as Tokens.Heading;
      container(`h${Math.min(heading.depth + 1, 6)}`, heading.tokens);
      return;
    }
    case "paragraph":
    case "blockquote":
    case "strong":
    case "em":
    case "del": {
      const tags = {
        paragraph: "p",
        blockquote: "blockquote",
        strong: "strong",
        em: "em",
        del: "del",
      };
      container(tags[token.type], token.tokens ?? []);
      return;
    }
    case "list": {
      const list = token as Tokens.List;
      const node = document.createElement(list.ordered ? "ol" : "ul");
      if (node instanceof HTMLOListElement && typeof list.start === "number")
        node.start = list.start;
      for (const item of list.items) {
        const li = document.createElement("li");
        if (item.task) li.append(document.createTextNode(item.checked ? "☑ " : "☐ "));
        appendTokens(li, item.tokens);
        node.append(li);
      }
      parent.append(node);
      return;
    }
    case "table": {
      const table = token as Tokens.Table;
      const wrapper = document.createElement("div");
      wrapper.className = "markdown-table";
      const node = document.createElement("table");
      for (const [index, cells] of [table.header, ...table.rows].entries()) {
        const row = document.createElement("tr");
        for (const cell of cells) {
          const td = document.createElement(index === 0 ? "th" : "td");
          appendTokens(td, cell.tokens);
          row.append(td);
        }
        node.append(row);
      }
      wrapper.append(node);
      parent.append(wrapper);
      return;
    }
    case "link": {
      const link = token as Tokens.Link;
      let url: URL;
      try {
        url = new URL(link.href);
      } catch {
        appendTokens(parent, link.tokens);
        return;
      }
      if (!["http:", "https:"].includes(url.protocol)) {
        appendTokens(parent, link.tokens);
        return;
      }
      const node = document.createElement("a");
      node.href = url.href;
      node.target = "_blank";
      node.rel = "noopener noreferrer";
      appendTokens(node, link.tokens);
      parent.append(node);
      return;
    }
    case "code":
    case "codespan": {
      const code = token as Tokens.Code | Tokens.Codespan;
      const node = document.createElement("code");
      node.textContent = code.text;
      if (token.type === "code") {
        const pre = document.createElement("pre");
        pre.append(node);
        parent.append(pre);
      } else parent.append(node);
      return;
    }
    case "hr":
    case "br":
      parent.append(document.createElement(token.type));
      return;
    case "text":
      if (token.tokens) {
        appendTokens(parent, token.tokens);
        return;
      }
      break;
  }
  // Includes raw HTML and unsupported extensions: show text, never execute it.
  const text: unknown = "text" in token ? token.text : undefined;
  parent.append(document.createTextNode(typeof text === "string" ? text : token.raw));
}

export function renderMarkdown(target: HTMLElement, source: string) {
  target.replaceChildren();
  appendTokens(target, marked.lexer(source));
}
