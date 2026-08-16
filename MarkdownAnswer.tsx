import ReactMarkdown from "react-markdown";

export function MarkdownAnswer({ children }: { children: string }) {
  return (
    <div className="prose-health text-sm">
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}
