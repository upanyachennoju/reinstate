import { z } from "zod";
import { completeValidated } from "./groq";
import { violationTypeSchema } from "./schemas";

export type ViolationType = z.infer<typeof violationTypeSchema>;
export type Field<T> = { value: T | null; note: string };
export type ParsedSuspension = {
  asin: Field<string>;
  product: Field<string>;
  date: Field<string>;
  complaintCount: Field<number>;
  violationType: Field<ViolationType>;
};

const field = <T>(value: T | null, note = "Found in notice"): Field<T> =>
  ({ value, note: value === null ? "Please enter or confirm" : note });

export function parseNoticePatterns(text: string): ParsedSuspension {
  const asin = text.match(/\bB0[A-Z0-9]{8}\b/i)?.[0].toUpperCase() ?? null;
  const product = text.match(/^\s*(?:product(?: name)?|item name|listing title)\s*[:=-]\s*([^\n\r]{2,160})/im)?.[1].trim() ?? null;
  const date = text.match(/\b\d{4}-\d{2}-\d{2}\b|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}\b|\b\d{1,2}\/\d{1,2}\/\d{4}\b/i)?.[0] ?? null;
  const count = text.match(/\b(\d{1,6})\s+(?:customer\s+)?complaints?\b|\bcomplaints?(?:\s+count)?\s*[:=-]\s*(\d{1,6})\b/i);
  const types: ViolationType[] = [];
  if (/\b(?:inauthentic|counterfeit|authenticity)\b/i.test(text)) types.push("inauthentic");
  if (/\bused[\s_-]+as[\s_-]+new\b|\bused item sold as new\b/i.test(text)) types.push("used_as_new");
  if (/\b(?:intellectual property|trademark|copyright|ip complaint|patent infringement)\b/i.test(text)) types.push("ip_complaint");
  return {
    asin: field(asin), product: field(product), date: field(date),
    complaintCount: field(count ? Number(count[1] ?? count[2]) : null),
    violationType: field(types.length === 1 ? types[0] : null, "Matched notice keywords"),
  };
}

const modelSchema = z.object({
  violation_type: violationTypeSchema.nullable(),
  product: z.string().max(160).nullable(),
  date: z.string().max(40).nullable(),
  complaint_count: z.number().int().nonnegative().nullable(),
});

export async function parseSuspension(text: string): Promise<ParsedSuspension> {
  const parsed = parseNoticePatterns(text);
  // A clear keyword classification needs no model call. Missing optional
  // fields remain editable and can be supplied by the seller.
  if (parsed.violationType.value) return parsed;
  try {
    const result = await completeValidated(modelSchema, [
      { role: "system", content: 'Classify this Amazon notice. Return JSON with violation_type (inauthentic, used_as_new, ip_complaint or null), product, date, complaint_count. Use null for missing facts. Copy product and date verbatim from the notice.' },
      { role: "user", content: text.slice(0, 12000) },
    ]);
    if (result.violation_type) parsed.violationType = field(result.violation_type, "Suggested by Groq; verify");
    if (!parsed.product.value && result.product && text.toLowerCase().includes(result.product.toLowerCase())) parsed.product = field(result.product, "Suggested from notice; verify");
    if (!parsed.date.value && result.date && text.includes(result.date)) parsed.date = field(result.date, "Suggested from notice; verify");
    if (parsed.complaintCount.value === null && result.complaint_count !== null && new RegExp("\\b" + result.complaint_count + "\\b").test(text)) {
      parsed.complaintCount = field(result.complaint_count, "Suggested from notice; verify");
    }
  } catch {
    // Manual review remains available when the model is unavailable.
  }
  return parsed;
}
