import { Fragment, type ReactNode } from "react";

function inlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).filter(Boolean);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("*") && part.endsWith("*")) return <em key={index}>{part.slice(1, -1)}</em>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function MarkdownContent({ text, className }: { text: string; className?: string }) {
  const normalizedText = text
    .replace(/\r/g, "")
    .replace(/[ \t]+(?=#{1,6}\s)/g, "\n\n")
    .replace(/\s+-\s+(?=\S)/g, "\n- ");
  const lines = normalizedText.split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) { index += 1; continue; }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const content = heading[2];
      const bodyStart = content.match(/\s+(?=(?:Based on|To avoid|To ensure|Recorded outcomes|An effective|A notable|Furthermore|For example|Ensure that|Failure to|The actual|Specifically,?)\b)/i)?.index;
      const title = bodyStart === undefined ? content : content.slice(0, bodyStart).trim();
      const body = bodyStart === undefined ? "" : content.slice(bodyStart).trim();
      const level = Math.min(heading[1].length + 1, 6);
      const Heading = ["h1", "h2", "h3", "h4", "h5", "h6"][level - 1] as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
      blocks.push(<Fragment key={index}><Heading>{inlineMarkdown(title)}</Heading>{body ? <p>{inlineMarkdown(body)}</p> : null}</Fragment>);
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (index < lines.length && /^\s*[-*]\s+/.test(lines[index])) {
        items.push(<li key={index}>{inlineMarkdown(lines[index].replace(/^\s*[-*]\s+/, ""))}</li>);
        index += 1;
      }
      blocks.push(<ul key={`list-${index}`}>{items}</ul>);
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !/^\s*(?:#{1,6}\s+|[-*]\s+)/.test(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push(<p key={`paragraph-${index}`}>{inlineMarkdown(paragraph.join(" "))}</p>);
  }

  return <div className={className}>{blocks}</div>;
}
