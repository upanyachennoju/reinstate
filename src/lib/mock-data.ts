import type { z } from "zod";
import type { poaSchema } from "./schemas";
import sellersData from "../../data/sellers.json";
import noticesData from "../../data/notices.json";
export type POA = z.infer<typeof poaSchema>;

export const sellers = sellersData.map((seller, index) => ({
  id: seller.bank,
  sourceId: seller.id,
  bank: seller.bank,
  name: seller.name,
  category: seller.category,
  initials: seller.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2),
  color: (["blue", "rose", "amber"] as const)[index % 3],
  evidenceOnFile: seller.evidence_on_file,
}));
export const notices = noticesData.map((notice) => ({
  id: notice.id,
  seller: notice.bank,
  title: notice.subject.replace(/^Action required:\s*/i, "").replace(/\s*\([^)]*\)$/, ""),
  asin: notice.asin,
  date: notice.received,
  type: notice.violation_type,
  text: notice.body,
}));
export const baseMemory = { observations: [], mental_model: "", recent_items: [] };
