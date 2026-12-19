import { NextResponse } from "next/server";
import { confirmedCaseSchema } from "@/lib/intake-schema";
import { MAX_NOTICE_BYTES, noticeExtension } from "@/lib/notice-file";
import { storeNoticeOriginal, removeNoticeOriginal } from "@/lib/notice-storage";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId } from "@/lib/workspace";

export const runtime = "nodejs";
export async function POST(request: Request) {
  let path: string | undefined;
  let caseId: string | undefined;
  try {
    const form = await request.formData();
    const workspace = getActiveWorkspaceId(form.get("workspace_id"));
    if (workspace !== "sandbox") return NextResponse.json({ message: "Demo is read-only." }, { status: 400 });
    const parsed = confirmedCaseSchema.safeParse(JSON.parse(String(form.get("fields") || "{}")));
    if (!parsed.success) return NextResponse.json({ message: "Please review the fields." }, { status: 400 });
    const repo = repository(workspace);
    if (!await repo.seller(parsed.data.seller_id)) return NextResponse.json({ message: "Choose a seller." }, { status: 400 });
    const file = form.get("file");
    if (file instanceof File) {
      if (!noticeExtension(file.name) || file.size > MAX_NOTICE_BYTES || !file.size) {
        return NextResponse.json({ message: "Choose a supported file up to 2 MB." }, { status: 400 });
      }
      path = await storeNoticeOriginal(file);
    }
    caseId = await repo.createCase(parsed.data);
    if (path && file instanceof File) await repo.addUpload(caseId, path, file.name.slice(0, 255));
    return NextResponse.json({ id: caseId });
  } catch (error) {
    if (caseId) await repository("sandbox").removeCase(caseId).catch(() => {});
    if (path) await removeNoticeOriginal(path).catch(() => {});
    console.error("Could not save suspension", error);
    return NextResponse.json({ message: "Could not save this suspension. Please try again." }, { status: 503 });
  }
}
