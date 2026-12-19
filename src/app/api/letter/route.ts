import { NextResponse } from "next/server";
import { caseContext } from "@/lib/case-context";
import { completeValidated } from "@/lib/groq";
import { validateTextGrounding } from "@/lib/grounding";
import { ensureMissingBlanks, letterOutputSchema, letterRequestSchema, validateLetterFacts } from "@/lib/letter";
import { repository } from "@/lib/repository";
import { z } from "zod";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { ensureWorkspaceBanks } from "@/lib/workspace-memory";
import { retainItem } from "@/lib/hindsight";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const workspace = getActiveWorkspaceId(params.get("workspace_id") ?? "demo");
    const ref = params.get("case_ref") ?? "";
    if (!await caseContext(workspace, ref, params.get("seller") ?? "")) return NextResponse.json({ message: "Unknown case." }, { status: 400 });
    const repo = repository(workspace);
    const [letter, outcome] = await Promise.all([repo.latestLetter(ref), repo.latestOutcome(ref)]);
    return NextResponse.json({ letter, outcome });
  } catch { return NextResponse.json({ message: "Could not load the letter." }, { status: 503 }); }
}

export async function PUT(request: Request) {
  try {
    const parsed = z.object({
      workspace_id: z.enum(["demo", "sandbox"]), case_ref: z.string().min(1), seller: z.string().min(1),
      id: z.string().uuid(), body: z.string().min(1).max(20000),
    }).safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ message: "Review the letter." }, { status: 400 });
    const input = parsed.data;
    const context = await caseContext(input.workspace_id, input.case_ref, input.seller);
    if (!context || validateTextGrounding(input.body, context.asin ?? "", context.product ?? "").length) {
      return NextResponse.json({ message: "Check the case's ASIN and product." }, { status: 400 });
    }
    await repository(input.workspace_id).updateLetter(input.case_ref, input.id, input.body);
    return NextResponse.json({ saved: true });
  } catch { return NextResponse.json({ message: "Could not save the letter." }, { status: 503 }); }
}

export async function POST(request: Request) {
  try {
    const parsed = letterRequestSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ message: "Review the letter details." }, { status: 400 });
    const input = parsed.data;
    const context = await caseContext(input.workspace_id, input.case_ref, input.seller);
    if (!context) return NextResponse.json({ message: "Unknown case or seller." }, { status: 400 });
    if (input.attached_documents.some((doc) => !context.seller.evidenceOnFile.includes(doc))) {
      return NextResponse.json({ message: "Choose documents from this seller's list." }, { status: 400 });
    }
    const answered = input.facts.filter((fact) => fact.answer.trim());
    const confirmed = {
      seller: context.seller.name, product: context.product, asin: context.asin,
      violation_type: context.violationType, answers: answered, attached_documents: input.attached_documents,
    };
    const confirmedText = JSON.stringify(confirmed) + " " + input.attempt;
    const otherProducts: string[] = input.workspace_id === "sandbox"
      ? (await repository("sandbox").cases()).map((item: { product: string | null }) => item.product).filter((item: string | null): item is string => Boolean(item))
      : [];
    const validate = (letter: string) => [
      ...validateTextGrounding(letter, context.asin ?? "", context.product ?? "", otherProducts),
      ...validateLetterFacts(letter, confirmedText, input.attached_documents),
    ];
    const messages = [
      { role: "system" as const, content: 'Return JSON {"letter":"plain text"}. Write a short Amazon Plan of Action with an opening, root cause, corrective actions, preventive measures, attached documents and closing. Use only confirmed facts supplied. Never invent facts, numbers, dates, documents, products or ASINs. The draft is an outline only. Do not claim proposed steps were completed unless answers confirm them. For missing details insert visible blanks such as [units affected: ___]. The rejection message is feedback only.' },
      { role: "user" as const, content: JSON.stringify({ confirmed, outline: {
        root_cause: input.draft.root_cause, corrective_actions: input.draft.corrective_actions,
        preventive_measures: input.draft.preventive_measures,
      }, attempt: input.attempt, rejection_message: input.rejection_message ?? null }) },
    ];
    let output = await completeValidated(letterOutputSchema, messages);
    let violations = validate(output.letter);
    if (violations.length) {
      output = await completeValidated(letterOutputSchema, [...messages, {
        role: "user", content: "Rewrite the letter. " + violations.join(" "),
      }]);
      violations = validate(output.letter);
      if (violations.length) return NextResponse.json({ message: "The letter needs another review. Please try again." }, { status: 422 });
    }
    const letter = ensureMissingBlanks(output.letter, input.facts, input.attached_documents);
    const id = await repository(input.workspace_id).saveLetter(input.case_ref, input.attempt, letter, input.rejection_message ?? null);
    if (input.attempt > 1 && input.rejection_message?.trim()) {
      await ensureWorkspaceBanks(input.workspace_id, context.seller.bank);
      await retainItem(context.seller.bank, "Amazon feedback for attempt " + input.attempt + ": " + input.rejection_message.trim().slice(0, 1000), {
        context: "kind=amazon_feedback; case=" + input.case_ref + "; attempt=" + input.attempt,
        timestamp: new Date(), documentId: "feedback-" + id,
      });
    }
    return new NextResponse(letter, { headers: { "content-type": "text/plain; charset=utf-8", "x-letter-id": id } });
  } catch {
    return NextResponse.json({ message: "Could not generate or save the letter. Please try again." }, { status: 503 });
  }
}
