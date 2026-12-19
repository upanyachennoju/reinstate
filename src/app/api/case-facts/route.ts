import { NextResponse } from "next/server";
import { z } from "zod";
import { factsSchema } from "@/lib/case-facts";
import { caseContext } from "@/lib/case-context";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { ensureWorkspaceBanks } from "@/lib/workspace-memory";
import { retainItem } from "@/lib/hindsight";

const input = z.object({ workspace_id: z.enum(["demo", "sandbox"]), case_ref: z.string().min(1).max(100), facts: factsSchema });
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const workspace = getActiveWorkspaceId(params.get("workspace_id") ?? "demo");
    const ref = params.get("case_ref") ?? "";
    if (!await caseContext(workspace, ref)) return NextResponse.json({ message: "Unknown case." }, { status: 400 });
    return NextResponse.json({ facts: await repository(workspace).facts(ref) });
  } catch { return NextResponse.json({ message: "Could not load facts." }, { status: 503 }); }
}
export async function POST(request: Request) {
  try {
    const parsed = input.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ message: "Review the facts." }, { status: 400 });
    const { workspace_id: workspace, case_ref: ref, facts } = parsed.data;
    const context = await caseContext(workspace, ref);
    if (!context) return NextResponse.json({ message: "Unknown case." }, { status: 400 });
    await repository(workspace).saveFacts(ref, facts);
    const answered = facts.filter((fact) => fact.answer.trim());
    if (answered.length) {
      try {
        await ensureWorkspaceBanks(workspace, context.seller.bank);
        await retainItem(context.seller.bank, "Confirmed case facts: " + answered.map((fact) => fact.question + " " + fact.answer.trim()).join(" | "), {
          context: "kind=case_facts; case=" + ref, timestamp: new Date(), documentId: "case-facts-" + ref,
        });
      } catch (error) {
        console.error("Case facts saved but memory sync failed", error instanceof Error ? error.name : "Unknown error");
        return NextResponse.json({ saved: true, memorySynced: false });
      }
    }
    return NextResponse.json({ saved: true, memorySynced: true });
  } catch { return NextResponse.json({ message: "Could not save or retain these facts. Please retry." }, { status: 503 }); }
}
