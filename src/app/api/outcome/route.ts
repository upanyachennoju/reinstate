import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { outcomeRequestSchema } from "@/lib/schemas";
import { caseContext } from "@/lib/case-context";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId, lessonBank } from "@/lib/workspace";
import { ensureWorkspaceBanks } from "@/lib/workspace-memory";
import { invalidateReflection } from "@/lib/reflection-cache";
import { listObservations, refreshAppealMentalModel, retainItem } from "@/lib/hindsight";
import { buildOutcomeMemory, decisionDays } from "@/lib/outcome-memory";

export async function POST(request: Request) {
  try {
    const parsed = outcomeRequestSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Review the outcome details." }, { status: 400 });
    const input = parsed.data;
    const workspace = getActiveWorkspaceId(input.workspace_id);
    const ref = workspace === "sandbox" ? input.case_id : input.case_ref;
    const context = ref ? await caseContext(workspace, ref, input.seller) : null;
    if (!ref || !context || (context.asin ?? "") !== input.asin || context.violationType !== input.violationType) {
      return NextResponse.json({ error: "Choose the matching suspension." }, { status: 400 });
    }
    if (input.attachedEvidence.some((item) => !context.seller.evidenceOnFile.includes(item))) {
      return NextResponse.json({ error: "Choose documents from this seller's list." }, { status: 400 });
    }
    if (input.filed_at && input.decided_at && decisionDays(input.filed_at, input.decided_at) === null) {
      return NextResponse.json({ error: "Decision date must follow the filing date." }, { status: 400 });
    }
    const stored = await repository(workspace).addOutcome({
      id: input.submission_id ?? randomUUID(), case_id: workspace === "sandbox" ? ref : null,
      case_ref: ref, attempt: input.attempt, result: input.result, reason: input.reason,
      poa: input.poa, style: input.style, sent_style: input.style, attached_evidence: input.attachedEvidence,
      filed_at: input.filed_at ?? null, decided_at: input.decided_at ?? null,
    });
    invalidateReflection(workspace, input.violationType);
    await ensureWorkspaceBanks(workspace, context.seller.bank);
    const memory = buildOutcomeMemory({
      seller: context.seller.name, violationType: input.violationType, asin: input.asin,
      product: context.product, attempt: input.attempt, style: input.style, result: input.result,
      documents: input.attachedEvidence, reason: input.reason, days: decisionDays(input.filed_at, input.decided_at),
    });
    const lessons = lessonBank(workspace);
    const options = { context: memory.context, timestamp: stored.created_at, metadata: {
      seller: context.seller.name, violation_type: input.violationType, result: input.result,
      style: input.style, evidence: memory.evidence,
    } };
    await Promise.all([
      retainItem(context.seller.bank, memory.content, { ...options, documentId: "outcome-" + stored.id }),
      retainItem(lessons, memory.content, { ...options, documentId: "lesson-" + stored.id }),
    ]);
    invalidateReflection(workspace, input.violationType);
    await refreshAppealMentalModel(lessons).catch(() => null);
    const [sellerObservations, lessonObservations] = await Promise.all([
      listObservations(context.seller.bank), listObservations(lessons),
    ]);
    return NextResponse.json({ id: stored.id, observations: [...lessonObservations, ...sellerObservations], consolidating: true });
  } catch {
    return NextResponse.json({ error: "Could not finish recording the outcome and its memory. Please retry." }, { status: 503 });
  }
}
