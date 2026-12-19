export function buildOutcomeMemory(input: {
  seller: string; violationType: string; asin: string; product: string | null; attempt: number;
  style: "generic_template" | "structured_poa"; result: "reinstated" | "rejected";
  documents: string[]; reason: string; days: number | null;
}) {
  const evidence = input.documents.join("+") || "none";
  const label = input.style === "generic_template" ? "template" : "structured";
  const product = input.product ? " (" + input.product + ")" : "";
  const duration = input.days === null ? "" : " after " + input.days + " days";
  const content = input.seller + ": " + input.violationType + " complaint" +
    (input.asin ? " on ASIN " + input.asin : "") + product + ". POA attempt " + input.attempt +
    " was a " + label + " POA with " + (input.documents.join(", ") || "no evidence") +
    "; root cause: not recorded here. Outcome: " + input.result + duration + "." +
    (input.reason.trim() ? " Reason: " + input.reason.trim().slice(0, 500) + "." : "");
  const context = "type=" + input.violationType + "; asin=" + input.asin.toUpperCase() +
    "; attempt=" + input.attempt + "; result=" + input.result + "; style=" + input.style + "; evidence=" + evidence;
  return { content, context, evidence };
}

export function decisionDays(filed?: string | null, decided?: string | null): number | null {
  if (!filed || !decided) return null;
  const days = (Date.parse(decided) - Date.parse(filed)) / 86400000;
  return Number.isFinite(days) && days >= 0 ? Math.round(days) : null;
}
