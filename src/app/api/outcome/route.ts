import { NextResponse } from "next/server";
import { outcomeRequestSchema } from "@/lib/schemas";
import { getActiveWorkspaceId, lessonBank } from "@/lib/workspace";
import { ensureWorkspaceBanks, workspaceSeller } from "@/lib/workspace-memory";
import { repository } from "@/lib/repository";
import { invalidateReflection } from "@/lib/reflection-cache";
import { getHindsightClient, listObservations, refreshAppealMentalModel, retainItem, withHindsightRetry } from "@/lib/hindsight";

export async function POST(request: Request) {
  const parsed = outcomeRequestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    const workspace = getActiveWorkspaceId(parsed.data.workspace_id);
    const lessonsBank = lessonBank(workspace);
    const seller = await workspaceSeller(workspace, parsed.data.seller);
    if (!seller) return NextResponse.json({ error: "Unknown seller bank." }, { status: 400 });
    const { result, reason, violationType, poa, style, attachedEvidence, asin } = parsed.data;
    if (workspace === "sandbox") {
      const savedCase = parsed.data.case_id ? await repository(workspace).case(parsed.data.case_id) : null;
      if (!savedCase || savedCase.seller_id !== seller.id || savedCase.violation_type !== violationType || (savedCase.asin ?? "") !== asin) {
        return NextResponse.json({ error: "Choose the matching saved suspension." }, { status: 400 });
      }
    }
    const invalidEvidence = attachedEvidence.filter((item) => !seller.evidenceOnFile.includes(item));
    if (invalidEvidence.length) return NextResponse.json({ error: "Attached evidence must be selected from this seller's evidence on file." }, { status: 400 });
    await ensureWorkspaceBanks(workspace, seller.bank);
    const existing = await withHindsightRetry(() => getHindsightClient().listMemories(seller.bank, { type: "experience", limit: 1000, offset: 0 }));
    const attempt = existing.items.filter((memory) => (memory.context ?? "").includes(`type=${violationType}`)).length + 1;
    const timestamp = new Date();
    const isoTimestamp = timestamp.toISOString();
    const evidenceSummary = attachedEvidence.length ? attachedEvidence.join("+") : "none";
    const styleLabel = style === "generic_template" ? "generic template" : "structured POA";
    const content = `${seller.name} received a ${violationType} complaint for ASIN ${asin}. POA attempt ${attempt} (${styleLabel}; ${poa.memory_used ? "memory-grounded" : "memory off"}) was ${result}. style=${style}; evidence=${evidenceSummary}. Draft evidence checklist: ${poa.evidence_checklist.join(", ") || "none"}. ${reason ? `Reason: ${reason}.` : ""}`;
    const context = `type=${violationType}; asin=${asin.toUpperCase()}; attempt=${attempt}; result=${result}; style=${style}; evidence=${evidenceSummary}`;
    const stored = workspace === "sandbox" && parsed.data.case_id
      ? await repository(workspace).addOutcome({ case_id: parsed.data.case_id, result, reason, poa, style, attached_evidence: attachedEvidence })
      : null;
    invalidateReflection(workspace, violationType);
    const documentId = stored ? "outcome-" + stored.id : `outcome-${seller.bank}-${timestamp.getTime()}`;
    await Promise.all([
      retainItem(seller.bank, content, { context, timestamp: isoTimestamp, documentId, metadata: { seller: seller.name, violation_type: violationType, result, style, evidence: evidenceSummary } }),
      retainItem(lessonsBank, content, { context, timestamp: isoTimestamp, documentId: `lesson-${documentId}`, metadata: { seller: seller.name, violation_type: violationType, result, style, evidence: evidenceSummary } }),
    ]);
    invalidateReflection(workspace, violationType);
    const mentalModelOperation = await refreshAppealMentalModel(lessonsBank).catch((error: unknown) => {
      console.warn("Could not refresh the inauthentic-item mental model:", error);
      return null;
    });
    const [sellerObservations, lessonObservations] = await Promise.all([listObservations(seller.bank), listObservations(lessonsBank)]);
    const observations = [...lessonObservations, ...sellerObservations];
    return NextResponse.json({ observations, consolidating: true, mental_model_operation_id: mentalModelOperation?.operation_id ?? null });
  } catch (error) {
    console.error("Recording outcome failed:", error);
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
    if (statusCode === 429) return NextResponse.json({ busy: true, error: "Memory is busy, retrying. Please try again in a moment." }, { status: 429 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Recording outcome failed." }, { status: 502 });
  }
}
