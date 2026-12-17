import { NextResponse } from "next/server";
import { appealRequestSchema, classificationSchema, poaSchema } from "@/lib/schemas";
import { sellers } from "@/lib/mock-data";
import { APPEAL_SYSTEM_PROMPT, groundingRepairPrompt, lessonReflectQuery, MEMORY_DRAFT_PROMPT, NO_MEMORY_DRAFT_PROMPT, POA_DRAFT_PROMPT, sellerRecallQuery, VIOLATION_CLASSIFICATION_PROMPT } from "@/lib/prompts";
import { completeValidated } from "@/lib/groq";
import { getHindsightClient, withHindsightRetry } from "@/lib/hindsight";
import appealsData from "../../../../data/appeals.json";
import noticesData from "../../../../data/notices.json";
import sellersData from "../../../../data/sellers.json";

type RetrievedMemory = { id: string; text: string; context?: string; type?: string };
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

const knownProductNames = [...new Set([
  ...appealsData.map((appeal) => appeal.product),
  ...noticesData.map((notice) => notice.product),
])].sort((a, b) => b.length - a.length);

function getDraftText(draft: Draft) {
  return [draft.root_cause, ...draft.corrective_actions, ...draft.preventive_measures, ...draft.evidence_checklist, ...draft.citations.map((citation) => citation.fact)].join("\n");
}

function draftGroundingViolations(draft: Draft, allowedAsin: string, allowedProduct: string) {
  const text = getDraftText(draft);
  const invalidAsins = [...new Set(text.match(/\bB0[A-Z0-9]{8}\b/gi) ?? [])].filter((asin) => asin.toUpperCase() !== allowedAsin.toUpperCase());
  const textWithoutCurrentProduct = allowedProduct ? text.replace(new RegExp(escapeRegExp(allowedProduct), "gi"), " ") : text;
  const invalidProducts = knownProductNames.filter((product) => product.toLowerCase() !== allowedProduct.toLowerCase() && textWithoutCurrentProduct.toLowerCase().includes(product.toLowerCase()));
  const completedClaims = draft.corrective_actions.some((action) => /\b(?:we|i|the seller)\s+(?:(?:have|has|already|did)\s+)?(?:removed|quarantined|audited|inspected|corrected|updated|implemented|trained|verified|segregated|reconciled|contacted|reviewed)\b|\b(?:has|have|was|were)\s+been\s+\w+ed\b/i.test(action));
  return [
    ...(invalidAsins.length ? ["Remove every ASIN except the current notice's ASIN."] : []),
    ...(invalidProducts.length ? ["Remove every known product name except the current notice's product."] : []),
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

function evidenceChecklist(seller: (typeof sellers)[number], violationType: string, requested: string[]) {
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
    const seller = sellers.find((item) => item.bank === parsed.data.seller || item.sourceId === parsed.data.seller);
    if (!seller) return NextResponse.json({ error: "Unknown seller bank." }, { status: 400 });
    const noticeText = parsed.data.noticeText.slice(0, MAX_NOTICE_CHARS);

    const classification = await completeValidated(classificationSchema, [
      { role: "system", content: VIOLATION_CLASSIFICATION_PROMPT },
      { role: "user", content: noticeText },
    ]);

    const currentNotice = noticesData.find((notice) => notice.seller === seller.sourceId && noticeText.includes(notice.asin));
    const allowedAsin = currentNotice?.asin ?? noticeText.match(/\bB0[A-Z0-9]{8}\b/i)?.[0] ?? "";
    const allowedProduct = currentNotice?.product ?? "";
    if (!allowedAsin) return NextResponse.json({ error: "The current notice must include its ASIN." }, { status: 400 });

    let sellerMemories: RetrievedMemory[] = [];
    let lessonMemories: RetrievedMemory[] = [];
    let lessonText = "";
    if (parsed.data.memory) {
      const client = getHindsightClient();
      const [sellerRecall, lessonHistory, lessonsReflection] = await Promise.all([
        client.recall(seller.bank, sellerRecallQuery(classification.violation_type), { maxTokens: 2048, budget: "mid" }),
        withHindsightRetry(() => client.listMemories("appeal-lessons", { type: "experience", limit: 1000, offset: 0 })),
        client.reflect("appeal-lessons", lessonReflectQuery(classification.violation_type), { budget: "high", includeFacts: true }),
      ]);
      sellerMemories = sellerRecall.results as RetrievedMemory[];
      const reflectedMemories = (lessonsReflection.based_on?.memories ?? []) as RetrievedMemory[];
      const lessonSources = [...(lessonHistory.items as RetrievedMemory[]), ...reflectedMemories];
      const roundOneRejection = lessonSources.find((memory) => {
        const source = `${memory.context ?? ""} ${memory.text}`.toLowerCase();
        return /inauthentic/.test(source) && /attempt\s*=?\s*1/.test(source) && /rejected|result=rejected/.test(source);
      });
      const uniqueLessons = [...new Map([...(roundOneRejection ? [roundOneRejection] : []), ...lessonSources].map((memory) => [memory.id, memory])).values()];
      lessonMemories = uniqueLessons.slice(0, 5);
      lessonText = sanitizeMemoryFact((lessonsReflection.text ?? "").slice(0, MAX_REFLECT_CHARS));
    }

    const hasSellerTypedHistory = sellerMemories.some((memory) => memoryMatchesType(memory, classification.violation_type));
    const roundOneRejection = lessonMemories.find((memory) => {
      const source = `${memory.context ?? ""} ${memory.text}`.toLowerCase();
      return /inauthentic/.test(source) && /attempt\s*=?\s*1/.test(source) && /rejected|result=rejected/.test(source);
    });
    const retrieved = [
      ...compactMemories(sellerMemories, 5, 700).map((memory) => ({ ...memory, text: sanitizeMemoryFact(memory.text), bank: seller.bank })),
      ...compactMemories(lessonMemories, 5, 500).map((memory) => ({ ...memory, text: sanitizeMemoryFact(memory.text), bank: "appeal-lessons" })),
    ];
    const validIds = new Set(retrieved.map((memory) => memory.id));
    const actualSources = new Map([
      ...sellerMemories.map((memory) => [memory.id, { ...memory, bank: seller.bank }] as const),
      ...lessonMemories.map((memory) => [memory.id, { ...memory, bank: "appeal-lessons" }] as const),
    ]);
    const userPrompt = [
      `Seller: ${seller.name}`,
      `Seller category: ${seller.category}`,
      `Current notice product: ${allowedProduct}`,
      `Current notice ASIN: ${allowedAsin}`,
      `Violation type: ${classification.violation_type}`,
      `Seller evidence_on_file (use only these IDs): ${seller.evidenceOnFile.join(", ")}`,
      `Notice:\n${noticeText}`,
      parsed.data.memory ? `Seller's own-bank memories (facts for this seller; identifying old product names and ASINs have been removed):\n${JSON.stringify(retrieved.filter((memory) => memory.bank === seller.bank))}` : "",
      parsed.data.memory ? `Cross-seller appeal-lessons (PATTERNS ONLY; never transfer entities or dates):\n${lessonText}\nRetrieved pattern sources with real IDs:\n${JSON.stringify(retrieved.filter((memory) => memory.bank === "appeal-lessons"))}` : "",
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
    return NextResponse.json(result);
  } catch (error) {
    console.error("Appeal drafting failed:", error);
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
    if (statusCode === 429) return NextResponse.json({ error: "Drafting is busy because Groq is rate limiting requests. The app retried with backoff; please wait briefly and try again." }, { status: 429 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Appeal drafting failed." }, { status: 502 });
  }
}
