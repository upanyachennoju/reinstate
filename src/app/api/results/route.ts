import { NextResponse } from "next/server";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId } from "@/lib/workspace";
import { sellers, notices } from "@/lib/mock-data";
import { type ResultRecord } from "@/lib/results";
import historical from "../../../../data/appeals.json";

function addDays(date: string, days: number) {
  const timestamp = Date.parse(date) + days * 86400000;
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString().slice(0, 10) : null;
}

export async function GET(request: Request) {
  try {
    const workspace = getActiveWorkspaceId(new URL(request.url).searchParams.get("workspace_id") ?? "sandbox");
    const records: ResultRecord[] = workspace === "demo" ? historical.map((row) => {
      const seller = sellers.find((item) => item.sourceId === row.seller);
      return { id: row.id, sellerId: seller?.id ?? row.bank, sellerName: seller?.name ?? row.seller,
        result: row.outcome as ResultRecord["result"], style: row.poa_style === "template" ? "generic_template" : "structured_poa",
        filedAt: row.date, decidedAt: addDays(row.date, row.days_to_decision) };
    }) : [];
    let warning = "";
    try {
      const repo = repository(workspace);
      const [rows, cases, sandboxSellers] = await Promise.all([
        repo.resultRows(), workspace === "sandbox" ? repo.cases() : Promise.resolve([]),
        workspace === "sandbox" ? repo.sellers() : Promise.resolve([]),
      ]);
      for (const row of rows) {
        const savedCase = workspace === "sandbox" ? cases.find((item: { id: string }) => item.id === row.case_ref) : null;
        const notice = workspace === "demo" ? notices.find((item) => item.id === row.case_ref) : null;
        const seller = workspace === "demo" ? sellers.find((item) => item.id === notice?.seller)
          : sandboxSellers.find((item) => item.id === savedCase?.seller_id);
        if (!seller) continue;
        records.push({ id: row.id, sellerId: seller.id, sellerName: seller.name, result: row.result,
          style: (row.sent_style || row.style) === "generic_template" ? "generic_template" : "structured_poa",
          filedAt: row.filed_at, decidedAt: row.decided_at });
      }
    } catch (error) {
      if (workspace === "sandbox") throw error;
      warning = "Saved demo outcomes are unavailable. Showing synthetic history only.";
    }
    return NextResponse.json({ records, warning });
  } catch { return NextResponse.json({ message: "Could not load results." }, { status: 503 }); }
}
