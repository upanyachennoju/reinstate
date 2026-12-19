import { NextResponse } from "next/server";
import { appealRequestSchema, classificationSchema, poaSchema } from "@/lib/schemas";
import { getActiveWorkspaceId, lessonBank } from "@/lib/workspace";
import { ensureWorkspaceBanks, workspaceSeller } from "@/lib/workspace-memory";
import { repository } from "@/lib/repository";
import { cachedReflection } from "@/lib/reflection-cache";
import { validateTextGrounding } from "@/lib/grounding";
import type { DocumentCounts } from "@/lib/document-history";
import { APPEAL_SYSTEM_PROMPT, groundingRepairPrompt, lessonReflectQuery, MEMORY_DRAFT_PROMPT, NO_MEMORY_DRAFT_PROMPT, POA_DRAFT_PROMPT, sellerRecallQuery, VIOLATION_CLASSIFICATION_PROMPT } from "@/lib/prompts";
import { completeValidated } from "@/lib/groq";
import { getHindsightClient, withHindsightRetry } from "@/lib/hindsight";
import appealsData from "../../../../data/appeals.json";
import noticesData from "../../../../data/notices.json";
import sellersData from "../../../../data/sellers.json";

type RetrievedMemory = { id: string; text: string; context?: string; type?: string; metadata?: Record<string, string>; document_id?: string };
type Draft = ReturnType<typeof poaSchema.parse>;
const MAX_NOTICE_CHARS = 12_000;
const MAX_REFLECT_CHARS = 2_400;

function compactMemories(memories: RetrievedMemory[], limit: number, textLimit: number) {
  return memories.slice(0, limit).map((memory) => ({
    id: memory.id,
    text: (memory.text ?? "").slice(0, textLimit),
    ...(memory.context ? { context: memory.context.slice(0, 240) } : {}),
    ...(memory.type ? { type: memory.type } : {}),
  }));
}

function memoryMatchesType(memory: RetrievedMemory, violationType: string) {
  const source = `${memory.context ?? ""} ${memory.text}`.toLowerCase();
  if (source.includes(`type=${violationType}`) || source.includes(violationType)) return true;
  if (violationType === "inauthentic") return /inauthentic|authenticity|counterfeit/.test(source);
  if (violationType === "used_as_new") return /used[- ]as[- ]new|condition/.test(source);
  return /ip_complaint|intellectual property/.test(source);
}

function outcomeResult(memory: RetrievedMemory): "rejected" | "reinstated" | null {
  const source = `${memory.context ?? ""} ${JSON.stringify(memory.metadata ?? {})} ${memory.text}`;
  const explicit = source.match(/\bresult\s*=\s*(rejected|reinstated)\b/i)?.[1]?.toLowerCase();
  const narrative = source.match(/\b(?:outcome\s*:\s*|was\s+)(rejected|reinstated)\b/i)?.[1]?.toLowerCase();
  const value = explicit ?? narrative;
  return value === "rejected" || value === "reinstated" ? value : null;
}

function sameOutcomeType(memory: RetrievedMemory, violationType: string) {
  const declared = `${memory.context ?? ""} ${JSON.stringify(memory.metadata ?? {})}`.match(/(?:^|[;,{\s])(?:type|violation_type)\s*=\s*["']?([a-z_]+)/i)?.[1];
  return declared ? declared.toLowerCase() === violationType : memoryMatchesType(memory, violationType);
}

function outcomeIdentity(memory: RetrievedMemory, violationType: string) {
  const source = `${memory.context ?? ""} ${memory.text}`;
  const seller = source.match(/^\s*([^:;]+)\s*:/)?.[1]?.trim().toLowerCase() ?? memory.metadata?.seller?.toLowerCase() ?? "";
  const asin = source.match(/\bB0[A-Z0-9]{8}\b/i)?.[0]?.toUpperCase() ?? "";
  const attempt = source.match(/\battempt\s*=?\s*(\d+)/i)?.[1] ?? "";
  const result = outcomeResult(memory) ?? "";
  return seller && attempt ? `${seller}|${violationType}|${asin}|${attempt}|${result}` : memory.id;
}

function outcomeEvidence(memory: RetrievedMemory): string[] {
  const source = `${memory.context ?? ""}; ${JSON.stringify(memory.metadata ?? {})}; ${memory.text}`;
  const match = source.match(/(?:^|[;,{\s])evidence\s*[:=]\s*["']?([^;,.}\n"']+)/i);
  return match?.[1].split(/[+,|]/).map((item) => item.trim().toLowerCase().replace(/\s+/g, "_")).filter((item) => item && item !== "none") ?? [];
}

function strategySummary(reflection: string, violationType: string, outcomeCount: number) {
  const plain = reflection
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*|__/g, "")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sentences = plain.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((part) => part.trim()).filter(Boolean) ?? [];
  if (!outcomeCount) return `No prior outcome for this seller's ${violationType} case is available yet. ${sentences[0] ?? "This draft uses the current notice and seller facts only."}`;
  return sentences.slice(0, 2).join(" ").slice(0, 460) || `Reflection found ${outcomeCount} prior ${violationType} outcome${outcomeCount === 1 ? "" : "s"}.`;
}

const knownProductNames = [...new Set([
  ...appealsData.map((appeal) => appeal.product),
  ...noticesData.map((notice) => notice.product),
])].sort((a, b) => b.length - a.length);

function getDraftText(draft: Draft) {
  return [draft.root_cause, ...draft.corrective_actions, ...draft.preventive_measures, ...draft.evidence_checklist, ...draft.citations.map((citation) => citation.fact)].join("\n");
}

function draftGroundingViolations(draft: Draft, allowedAsin: string, allowedProduct: string) {
  const text = getDraftText(draft);
  const completedClaims = draft.corrective_actions.some((action) => /\b(?:we|i|the seller)\s+(?:(?:have|has|already|did)\s+)?(?:removed|quarantined|audited|inspected|corrected|updated|implemented|trained|verified|segregated|reconciled|contacted|reviewed)\b|\b(?:has|have|was|were)\s+been\s+\w+ed\b/i.test(action));
  return [
    ...validateTextGrounding(text, allowedAsin, allowedProduct),
    ...(completedClaims ? ["Rewrite corrective actions as proposed steps, not completed claims."] : []),
  ];
}

function escapeRegExp(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function sanitizeMemoryFact(text: string) {
  let safe = text;
  for (const product of knownProductNames) safe = safe.replace(new RegExp(escapeRegExp(product), "gi"), "[product omitted]");
  for (const asin of safe.match(/\bB0[A-Z0-9]{8}\b/gi) ?? []) safe = safe.replace(new RegExp(`\\b${escapeRegExp(asin)}\\b`, "gi"), "[ASIN omitted]");
  for (const seller of sellersData) safe = safe.replace(new RegExp(escapeRegExp(seller.name), "gi"), "[seller omitted]");
  return safe
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, "[another date]")
    .replace(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+20\d{2}\b/gi, "[another date]")
    .slice(0, 700);
}

function evidenceChecklist(seller: { evidenceOnFile: string[] }, violationType: string, requested: string[]) {
  if (violationType === "inauthentic") {
    const base = ["supplier_invoice", "gst_invoice", "qc_photos", "fnsku_audit_trail"];
    const certificates = seller.evidenceOnFile.filter((item) => /certificate|test_report/i.test(item));
    return [...base, ...certificates].filter((item) => seller.evidenceOnFile.includes(item));
  }
  return [...new Set(requested.flatMap((entry) => seller.evidenceOnFile.filter((item) => entry.toLowerCase().includes(item.toLowerCase()))))];
}

function markProposedActions(actions: string[]) {
  return actions.map((action) => {
    const clean = action.replace(/^\s*(?:\[CONFIRM WITH SELLER\]\s*)?(?:proposed(?: step)?\s*:\s*)?/i, "").trim();
    return `[CONFIRM WITH SELLER] Proposed step: ${clean}`;
  });
}

export async function POST(request: Request) {
  const parsed = appealRequestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  try {
    const workspace = getActiveWorkspaceId(parsed.data.workspace_id);
    const lessonsBank = lessonBank(workspace);
    const seller = await workspaceSeller(workspace, parsed.data.seller);
    if (!seller) return NextResponse.json({ error: "Unknown seller bank." }, { status: 400 });
    const savedCase = workspace === "sandbox" && parsed.data.case_id ? await repository(workspace).case(parsed.data.case_id) : null;
    if (workspace === "sandbox" && (!savedCase || savedCase.seller_id !== seller.id)) {
      return NextResponse.json({ error: "Choose a saved suspension for this seller." }, { status: 400 });
    }
    const noticeText = (savedCase?.notice_text ?? parsed.data.noticeText).slice(0, MAX_NOTICE_CHARS);
    const classification = savedCase ? classificationSchema.parse({ violation_type: savedCase.violation_type }) : await completeValidated(classificationSchema, [
      { role: "system", content: VIOLATION_CLASSIFICATION_PROMPT },
      { role: "user", content: noticeText },
    ]);

    const currentNotice = noticesData.find((notice) => notice.seller === seller.sourceId && noticeText.includes(notice.asin));
    const allowedAsin = savedCase?.asin ?? currentNotice?.asin ?? noticeText.match(/\bB0[A-Z0-9]{8}\b/i)?.[0] ?? "";
    const allowedProduct = savedCase?.product ?? currentNotice?.product ?? "";
    if (!allowedAsin && workspace === "demo") return NextResponse.json({ error: "The current notice must include its ASIN." }, { status: 400 });

    let sellerMemories: RetrievedMemory[] = [];
    let lessonMemories: RetrievedMemory[] = [];
    let lessonText = "";
    let reflectionText = "";
    let priorOutcomeCounts = { total: 0, rejected: 0, reinstated: 0 };
    let sellerPriorOutcomeCount = 0;
    let evidenceSupport: Record<string, string> = {};
    const documentCounts: DocumentCounts = {};
    let escalationWarning = "";
    if (parsed.data.memory) {
      await ensureWorkspaceBanks(workspace, seller.bank);
      const client = getHindsightClient();
      const feedback = parsed.data.attempt > 1
        ? "\nAttempt " + parsed.data.attempt + ". Amazon feedback: " + (parsed.data.rejection_message || "No message provided")
        : "";
      const [sellerRecall, lessonHistory, lessonsReflection] = await Promise.all([
        client.recall(seller.bank, sellerRecallQuery(classification.violation_type) + feedback, { maxTokens: 2048, budget: "mid" }),
        withHindsightRetry(() => client.listMemories(lessonsBank, { type: "experience", limit: 1000, offset: 0 })),
        parsed.data.attempt > 1
          ? client.reflect(lessonsBank, lessonReflectQuery(classification.violation_type) + feedback, { budget: "high", includeFacts: true })
          : cachedReflection(workspace, classification.violation_type, () =>
            client.reflect(lessonsBank, lessonReflectQuery(classification.violation_type), { budget: "high", includeFacts: true })),
      ]);
      sellerMemories = sellerRecall.results as RetrievedMemory[];
      const reflectedMemories = (lessonsReflection.based_on?.memories ?? []) as RetrievedMemory[];
      const lessonSources = [...(lessonHistory.items as RetrievedMemory[]), ...reflectedMemories];
      const roundOneRejection = workspace === "demo" && lessonSources.find((memory) => {
        const source = `${memory.context ?? ""} ${memory.text}`.toLowerCase();
        return /inauthentic/.test(source) && /attempt\s*=?\s*1/.test(source) && /rejected|result=rejected/.test(source);
      });
      // The reflection's source memories are the exact cross-seller evidence
      // used for this draft. Include its violation-specific outcome facts and
      // a small set of other reflected pattern sources; only those records
      // contribute to the user-facing outcome counts.
      const typedOutcomeMemories = reflectedMemories.filter((memory) => sameOutcomeType(memory, classification.violation_type) && outcomeResult(memory));
      sellerPriorOutcomeCount = new Set(sellerMemories.filter((memory) => sameOutcomeType(memory, classification.violation_type) && outcomeResult(memory)).map((memory) => outcomeIdentity(memory, classification.violation_type))).size;
      const uniqueLessons = [...new Map([
        ...(roundOneRejection ? [roundOneRejection] : []),
        ...typedOutcomeMemories.slice(0, 20),
        ...reflectedMemories.slice(0, 4),
      ].map((memory) => [memory.id, memory])).values()];
      lessonMemories = uniqueLessons.slice(0, 25);
      const includedOutcomes = [...sellerMemories.slice(0, 5), ...lessonMemories]
        .filter((memory) => sameOutcomeType(memory, classification.violation_type) && outcomeResult(memory));
      const uniqueOutcomes = [...new Map(includedOutcomes.map((memory) => [outcomeIdentity(memory, classification.violation_type), memory])).values()];
      priorOutcomeCounts = {
        total: uniqueOutcomes.length,
        rejected: uniqueOutcomes.filter((memory) => outcomeResult(memory) === "rejected").length,
        reinstated: uniqueOutcomes.filter((memory) => outcomeResult(memory) === "reinstated").length,
      };
      lessonText = sanitizeMemoryFact((lessonsReflection.text ?? "").slice(0, MAX_REFLECT_CHARS));
      reflectionText = lessonsReflection.text ?? "";

      // Evidence notes are calculated only from the actual, typed outcome
      // memories returned by this reflection. Counts are displayed as a
      // retrieved sample and are omitted when none of those outcomes support it.
      const reflectedOutcomes = [...new Map(lessonMemories
        .filter((memory) => sameOutcomeType(memory, classification.violation_type) && outcomeResult(memory) === "reinstated")
        .map((memory) => [outcomeIdentity(memory, classification.violation_type), memory])).values()];
      const retrievedOutcomes = [...new Map(lessonMemories
        .filter((memory) => sameOutcomeType(memory, classification.violation_type) && outcomeResult(memory))
        .map((memory) => [outcomeIdentity(memory, classification.violation_type), memory])).values()];
      for (const memory of retrievedOutcomes) {
        for (const name of new Set(outcomeEvidence(memory))) {
          const count = documentCounts[name] ?? { worked: 0, used: 0 };
          count.used += 1;
          if (outcomeResult(memory) === "reinstated") count.worked += 1;
          documentCounts[name] = count;
        }
      }
      const successfulEvidence = new Map<string, number>();
      for (const memory of reflectedOutcomes) for (const item of outcomeEvidence(memory)) successfulEvidence.set(item, (successfulEvidence.get(item) ?? 0) + 1);
      for (const item of seller.evidenceOnFile) {
        const count = successfulEvidence.get(item.toLowerCase()) ?? 0;
        if (count > 0 && reflectedOutcomes.length > 0) evidenceSupport[item] = `${count} of ${reflectedOutcomes.length} reinstated ${classification.violation_type} appeals included this (retrieved memories)`;
      }

      const sameAsinRejected = [...new Map(sellerMemories
        .filter((memory) => outcomeResult(memory) === "rejected")
        .filter((memory) => `${memory.context ?? ""} ${memory.text}`.match(/\basin\s*=\s*(B0[A-Z0-9]{8})\b/i)?.[1]?.toUpperCase() === allowedAsin.toUpperCase())
        .map((memory) => [outcomeIdentity(memory, classification.violation_type), memory])).values()];
      const rejectedAttempts = new Set(sameAsinRejected.map((memory) => `${outcomeIdentity(memory, classification.violation_type)}|${memory.context?.match(/attempt\s*=?\s*(\d+)/i)?.[1] ?? memory.id}`));
      if (rejectedAttempts.size >= 2) escalationWarning = `This ASIN has ${rejectedAttempts.size} rejected attempts in this seller's retrieved history. Do not resend a generic template; escalate the review and verify the unresolved cause.`;
    }

    const hasSellerTypedHistory = sellerMemories.some((memory) => memoryMatchesType(memory, classification.violation_type));
    const roundOneRejection = workspace === "demo" && lessonMemories.find((memory) => {
      const source = `${memory.context ?? ""} ${memory.text}`.toLowerCase();
      return /inauthentic/.test(source) && /attempt\s*=?\s*1/.test(source) && /rejected|result=rejected/.test(source);
    });
    const retrieved = [
      ...compactMemories(sellerMemories, 5, 700).map((memory) => ({ ...memory, text: sanitizeMemoryFact(memory.text), context: memory.context ? sanitizeMemoryFact(memory.context) : undefined, bank: seller.bank })),
      ...compactMemories(lessonMemories, 25, 500).map((memory) => ({ ...memory, text: sanitizeMemoryFact(memory.text), context: memory.context ? sanitizeMemoryFact(memory.context) : undefined, bank: lessonsBank })),
    ];
    const validIds = new Set(retrieved.map((memory) => memory.id));
    const actualSources = new Map([
      ...sellerMemories.map((memory) => [memory.id, { ...memory, bank: seller.bank }] as const),
      ...lessonMemories.map((memory) => [memory.id, { ...memory, bank: lessonsBank }] as const),
    ]);
    const userPrompt = [
      `Seller: ${seller.name}`,
      `Seller category: ${seller.category}`,
      `Current notice product: ${allowedProduct}`,
      `Current notice ASIN: ${allowedAsin}`,
      `Violation type: ${classification.violation_type}`,
      `Seller evidence_on_file (use only these IDs): ${seller.evidenceOnFile.join(", ")}`,
      `Notice:\n${noticeText}`,
      parsed.data.attempt > 1 ? "Amazon feedback for attempt " + parsed.data.attempt + " (feedback only): " + (parsed.data.rejection_message || "None provided") : "",
      parsed.data.memory ? `Seller's own-bank memories (facts for this seller; identifying old product names and ASINs have been removed):\n${JSON.stringify(retrieved.filter((memory) => memory.bank === seller.bank))}` : "",
      parsed.data.memory ? `Cross-seller appeal-lessons (PATTERNS ONLY; never transfer entities or dates):\n${lessonText}\nRetrieved pattern sources with real IDs:\n${JSON.stringify(retrieved.filter((memory) => memory.bank === lessonsBank))}` : "",
    ].filter(Boolean).join("\n\n");
    const draftMessages = [
      { role: "system", content: `${APPEAL_SYSTEM_PROMPT}\n${parsed.data.memory ? MEMORY_DRAFT_PROMPT : NO_MEMORY_DRAFT_PROMPT}\n${POA_DRAFT_PROMPT}` },
      { role: "user", content: userPrompt },
    ] as const;
    let draft = await completeValidated(poaSchema, [...draftMessages]);
    const violations = draftGroundingViolations(draft, allowedAsin, allowedProduct);
    if (violations.length) {
      draft = await completeValidated(poaSchema, [
        ...draftMessages,
        { role: "user", content: `Your draft failed the grounding check: ${violations.join(" ")} ${groundingRepairPrompt}` },
      ]);
      const remainingViolations = draftGroundingViolations(draft, allowedAsin, allowedProduct);
      if (remainingViolations.length) throw new Error(`Draft failed the grounding check after regeneration: ${remainingViolations.join(" ")}`);
    }

    const citations = parsed.data.memory ? draft.citations.filter((citation) => validIds.has(citation.memory_id)).map((citation) => {
      const source = actualSources.get(citation.memory_id)!;
      return { memory_id: source.id, bank: source.bank, fact: sanitizeMemoryFact(source.text) };
    }) : [];
    if (parsed.data.memory && roundOneRejection && !citations.some((citation) => citation.memory_id === roundOneRejection.id)) {
      const source = actualSources.get(roundOneRejection.id)!;
      citations.unshift({ memory_id: source.id, bank: source.bank, fact: `Round 1 rejection pattern: ${sanitizeMemoryFact(source.text)}` });
    }
    const actions = markProposedActions(draft.corrective_actions);
    const rootCause = hasSellerTypedHistory ? draft.root_cause : `Verify whether sourcing records and item-level authenticity checks for this seller's ${seller.category} category support the current notice; the notice does not establish a root cause.`;
    const checklist = evidenceChecklist(seller, classification.violation_type, draft.evidence_checklist);
    const result = poaSchema.parse({
      ...draft,
      violation_type: classification.violation_type,
      memory_used: parsed.data.memory,
      root_cause: rootCause,
      corrective_actions: actions,
      no_history_notice: parsed.data.memory && !hasSellerTypedHistory ? "No prior outcomes for this violation type." : null,
      evidence_checklist: checklist,
      citations,
    });
    return NextResponse.json(result, { headers: {
      "x-reinstate-prior-outcomes": String(priorOutcomeCounts.total),
      "x-reinstate-rejections": String(priorOutcomeCounts.rejected),
      "x-reinstate-reinstatements": String(priorOutcomeCounts.reinstated),
      "x-reinstate-strategy": encodeURIComponent(sanitizeMemoryFact(strategySummary(reflectionText, classification.violation_type, sellerPriorOutcomeCount))),
      "x-reinstate-evidence-support": encodeURIComponent(JSON.stringify(evidenceSupport)),
      "x-reinstate-document-counts": encodeURIComponent(JSON.stringify(documentCounts)),
      "x-reinstate-escalation": encodeURIComponent(escalationWarning),
    } });
  } catch (error) {
    console.error("Appeal drafting failed:", error);
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
    if (statusCode === 429) {
      const retryHint = error instanceof Error ? error.message.match(/please try again in ([^.]+)/i)?.[1] : undefined;
      const retryAfter = typeof error === "object" && error !== null && "retryAfter" in error ? String(error.retryAfter ?? "") : "";
      return NextResponse.json({ error: `Groq is rate-limited${retryHint ? `; retry in ${retryHint}` : ". Wait briefly"}. Then use Regenerate.` }, {
        status: 429,
        headers: retryAfter ? { "retry-after": retryAfter } : undefined,
      });
    }
    return NextResponse.json({ error: error instanceof Error ? error.message : "Appeal drafting failed." }, { status: 502 });
  }
}
