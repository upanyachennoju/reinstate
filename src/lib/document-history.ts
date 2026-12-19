export type DocumentCount = { worked: number; used: number };
export type DocumentCounts = Record<string, DocumentCount>;
export function suggestedDocuments(type: string, draft: string[]) {
  const suggestions = type === "inauthentic" ? ["supplier_invoice", "gst_invoice", "qc_photos", "fnsku_audit_trail"]
    : type === "used_as_new" ? ["qc_photos", "fnsku_audit_trail"]
    : ["authorization_letter", "complainant_retraction"];
  return [...new Set([...draft, ...suggestions])];
}
