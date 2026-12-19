import { NextResponse } from "next/server";
import { getActiveWorkspaceId, lessonBank } from "@/lib/workspace";
import { ensureWorkspaceBanks, workspaceSeller } from "@/lib/workspace-memory";
import { getHindsightClient, getMentalModel, listObservations, listRecentlyRetained, withHindsightRetry } from "@/lib/hindsight";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const workspace = getActiveWorkspaceId(params.get("workspace_id") ?? "demo");
    const lessonsBank = lessonBank(workspace);
    const seller = await workspaceSeller(workspace, params.get("seller") ?? "");
    if (!seller) return NextResponse.json({ error: "Choose a valid seller." }, { status: 400 });
    await ensureWorkspaceBanks(workspace, seller.bank);
    const client = getHindsightClient();
    const [sellerObservations, lessonObservations, mentalModel, recentItems, pending] = await Promise.all([
      listObservations(seller.bank),
      listObservations(lessonsBank),
      getMentalModel(lessonsBank),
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
