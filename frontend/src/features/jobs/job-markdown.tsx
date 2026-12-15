import remarkGfm from "remark-gfm";
import Markdown from "react-markdown";

export function JobMarkdown({ text }: { text: string }) {
  return (
    <div className="jobs-markdown">
      <Markdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]}>
        {text}
      </Markdown>
    </div>
  );
}
