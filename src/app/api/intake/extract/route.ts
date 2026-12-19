import { NextResponse } from "next/server";
import { extractNoticeText, MAX_NOTICE_BYTES, noticeExtension } from "@/lib/notice-file";
import { getActiveWorkspaceId } from "@/lib/workspace";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    if (getActiveWorkspaceId(form.get("workspace_id")) !== "sandbox") {
      return NextResponse.json({ text: "", unreadable: true }, { status: 400 });
    }
    const file = form.get("file");
    if (!(file instanceof File) || !noticeExtension(file.name) || file.size > MAX_NOTICE_BYTES) {
      return NextResponse.json({ text: "", unreadable: true });
    }
    const text = await extractNoticeText(file);
    return NextResponse.json({ text, unreadable: !text });
  } catch {
    return NextResponse.json({ text: "", unreadable: true });
  }
}
