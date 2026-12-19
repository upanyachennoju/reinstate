import { z } from "zod";

export const violationTypeSchema = z.enum(["inauthentic", "used_as_new", "ip_complaint"]);
export const classificationSchema = z.object({ violation_type: violationTypeSchema });
export const citationSchema = z.object({ memory_id: z.string(), bank: z.string(), fact: z.string() });
export const poaSchema = z.object({
  violation_type: violationTypeSchema,
  memory_used: z.boolean(),
  no_history_notice: z.string().nullable(),
  root_cause: z.string(),
  corrective_actions: z.array(z.string()),
  preventive_measures: z.array(z.string()),
  evidence_checklist: z.array(z.string()),
  citations: z.array(citationSchema),
});
export const appealRequestSchema = z.object({
  workspace_id: z.enum(["demo", "sandbox"]).default("demo"), case_id: z.string().optional(),
  seller: z.string(), noticeText: z.string().min(1), memory: z.boolean(),
  attempt: z.number().int().min(1).max(10).default(1), rejection_message: z.string().max(4000).optional(),
});
export const outcomeRequestSchema = z.object({
  workspace_id: z.enum(["demo", "sandbox"]).default("demo"),
  case_id: z.string().optional(),
  case_ref: z.string().optional(),
  submission_id: z.string().uuid().optional(),
  attempt: z.number().int().min(1).max(10).default(1),
  filed_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  decided_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  seller: z.string(),
  asin: z.string().regex(/^B0[A-Z0-9]{8}$/i).or(z.literal("")),
  violationType: violationTypeSchema,
  poa: poaSchema,
  result: z.enum(["reinstated", "rejected"]),
  reason: z.string().max(4000),
  style: z.enum(["generic_template", "structured_poa"]),
  attachedEvidence: z.array(z.string()),
});
export const memoryRequestSchema = z.object({ seller: z.string().min(1) });
