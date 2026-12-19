import "server-only";
import { simpleParser } from "mailparser";

export const MAX_NOTICE_BYTES = 2 * 1024 * 1024;
export const NOTICE_EXTENSIONS = ["txt", "eml", "pdf"] as const;
export function noticeExtension(name: string) {
  const extension = name.toLowerCase().split(".").pop();
  return NOTICE_EXTENSIONS.find((item) => item === extension);
}

export async function extractNoticeText(file: File): Promise<string> {
  const extension = noticeExtension(file.name);
  if (!extension || file.size > MAX_NOTICE_BYTES || !file.size) return "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (extension === "txt") return new TextDecoder().decode(bytes).trim();
  if (extension === "eml") {
    const message = await simpleParser(Buffer.from(bytes), { skipImageLinks: true, skipHtmlToText: true });
    return (message.text || "").trim();
  }
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") return "";
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" "));
      page.cleanup();
    }
    return pages.join("\n").trim();
  } finally {
    await task.destroy();
  }
}
