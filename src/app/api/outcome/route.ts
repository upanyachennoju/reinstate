import { NextResponse } from "next/server";
import { outcomeRequestSchema } from "@/lib/schemas";
import { baseMemory } from "@/lib/mock-data";
import { mockOutcomes } from "@/lib/mock-state";
export async function POST(request: Request) {
  const parsed = outcomeRequestSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const { result, reason, violationType } = parsed.data;
  mockOutcomes.push({ seller: parsed.data.seller, violationType, result, reason, id: `mem_${Date.now()}` });
  const observation = { id: `obs-${Date.now()}`, belief: `${violationType.replaceAll("_", " ")} appeals improve when operators address the specific rejection reason: ${reason || "document the outcome and evidence"}.`, evidence_count: 1, history: [`${result === "reinstated" ? "Reinstated" : "Rejected"}: ${reason || "Outcome recorded from demo"}`] };
  return NextResponse.json({ observations: [observation, ...baseMemory.observations], consolidating: true, retained: `Outcome recorded: ${violationType} POA ${result}. ${reason}` });
}
