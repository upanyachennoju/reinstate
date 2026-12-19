import { z } from "zod";
import { violationTypeSchema } from "./schemas";

export const documentNames = [
  "supplier_invoice", "gst_invoice", "qc_photos", "fnsku_audit_trail",
  "authorization_letter", "complainant_retraction", "test_report",
] as const;
export const confirmedCaseSchema = z.object({
  seller_id: z.string().min(1),
  notice_text: z.string().trim().min(1).max(120000),
  asin: z.string().regex(/^B0[A-Z0-9]{8}$/i).nullable(),
  product: z.string().max(160).nullable(),
  notice_date: z.string().max(40).nullable(),
  complaint_count: z.number().int().nonnegative().nullable(),
  violation_type: violationTypeSchema,
});
export const newSellerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(120),
  documents: z.array(z.enum(documentNames)).max(documentNames.length),
});
