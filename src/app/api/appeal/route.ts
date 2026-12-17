import { NextResponse } from "next/server";
import { appealRequestSchema } from "@/lib/schemas";
import { draftPOA, notices } from "@/lib/mock-data";
import { mockOutcomes } from "@/lib/mock-state";
export async function POST(request: Request) {
  const parsed = appealRequestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const match = notices.find((n) => n.seller === parsed.data.seller && parsed.data.noticeText.includes(n.asin));
  const violation = match?.type ?? "inauthentic";
  const hasHistory = parsed.data.memory && (violation !== "inauthentic" || mockOutcomes.some((outcome) => outcome.violationType === violation));
  const poa = draftPOA(violation, parsed.data.memory, hasHistory);
  if (violation === "inauthentic" && hasHistory) {
    const prior = mockOutcomes.findLast((outcome) => outcome.violationType === violation);
    if (prior && poa.citations[0]) poa.citations[0] = { ...poa.citations[0], memory_id: prior.id, fact: `Prior ${prior.result} outcome: ${prior.reason || "supplier documentation and verification controls were reviewed."}` };
  }
  return NextResponse.json(poa);
}
