import { decisionDays } from "./outcome-memory";

export type ResultRecord = {
  id: string; sellerId: string; sellerName: string; result: "reinstated" | "rejected";
  style: "generic_template" | "structured_poa"; filedAt: string | null; decidedAt: string | null;
};
export function summarizeResults(records: ResultRecord[]) {
  const decided = records.filter((row) => row.result === "reinstated" || row.result === "rejected");
  const durations = decided.map((row) => decisionDays(row.filedAt, row.decidedAt)).filter((days): days is number => days !== null);
  const rate = (rows: ResultRecord[]) => rows.length ? rows.filter((row) => row.result === "reinstated").length / rows.length : null;
  const months = new Map<string, ResultRecord[]>();
  for (const row of decided) {
    if (!row.decidedAt || !/^\d{4}-\d{2}-\d{2}/.test(row.decidedAt)) continue;
    const month = row.decidedAt.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), row]);
  }
  return {
    appealsFiled: records.length, reinstated: decided.filter((row) => row.result === "reinstated").length,
    averageDays: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
    durationCount: durations.length,
    genericRate: rate(decided.filter((row) => row.style === "generic_template")),
    structuredRate: rate(decided.filter((row) => row.style === "structured_poa")),
    overTime: [...months.entries()].sort(([a], [b]) => a.localeCompare(b))
      .map(([month, rows]) => ({ month, count: rows.length, rate: rate(rows) ?? 0 })),
  };
}
