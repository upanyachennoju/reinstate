import { NextResponse } from "next/server";
import { sellers } from "@/lib/mock-data";
import { getHindsightClient, getMentalModel, listObservations, listRecentlyRetained, withHindsightRetry } from "@/lib/hindsight";

export async function GET(request: Request) {
  const requestedSeller = new URL(request.url).searchParams.get("seller");
  const seller = sellers.find((item) => item.bank === requestedSeller || item.sourceId === requestedSeller);
  if (!seller) return NextResponse.json({ error: "Provide a valid seller bank in the seller query parameter." }, { status: 400 });
  try {
    const client = getHindsightClient();
    const [sellerObservations, lessonObservations, mentalModel, recentItems, pending] = await Promise.all([
      listObservations(seller.bank),
      listObservations("appeal-lessons"),
      getMentalModel("appeal-lessons"),
      listRecentlyRetained(seller.bank),
      withHindsightRetry(() => client.listMemories(seller.bank, { type: "experience", consolidationState: "pending", limit: 1, offset: 0 })),
    ]);
    return NextResponse.json({
      seller: seller.name,
      observations: [...lessonObservations, ...sellerObservations],
      mental_model: mentalModel,
      recent_items: recentItems,
      consolidating: pending.total > 0,
    });
  } catch (error) {
    console.error("Loading memory failed:", error);
    const statusCode = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
    if (statusCode === 429) return NextResponse.json({ busy: true, error: "Memory is busy, retrying. Please try again in a moment." }, { status: 429 });
    return NextResponse.json({ error: error instanceof Error ? error.message : "Loading memory failed." }, { status: 502 });
  }
}
