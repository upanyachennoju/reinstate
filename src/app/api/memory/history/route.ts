import { NextResponse } from "next/server";
import { getObservationHistory } from "@/lib/hindsight";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const bank = params.get("bank");
  const memoryId = params.get("memoryId");
  if (!bank || !memoryId) return NextResponse.json({ error: "Provide bank and memoryId." }, { status: 400 });
  try {
    const result = await getObservationHistory(bank, memoryId);
    return NextResponse.json({ history: result.entries, supportingFactsOnly: result.supportingFactsOnly });
  } catch (error) {
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
    if (statusCode === 429) {
      return NextResponse.json({ busy: true, error: "Memory is busy, retrying. Please try again in a moment." }, { status: 429 });
    }
    console.error("Loading observation history failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Loading observation history failed." }, { status: 502 });
  }
}
