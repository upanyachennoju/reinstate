import { z } from "zod";
import { factQuestions, factsSchema } from "./case-facts";
import { poaSchema } from "./schemas";
import { documentNames } from "./intake-schema";

export const letterRequestSchema = z.object({
  workspace_id: z.enum(["demo", "sandbox"]), case_ref: z.string().min(1).max(100),
  seller: z.string().min(1), draft: poaSchema, facts: factsSchema,
  attempt: z.number().int().min(1).max(10),
  rejection_message: z.string().max(4000).optional(),
  attached_documents: z.array(z.string().max(100)).max(40).default([]),
});
export const letterOutputSchema = z.object({ letter: z.string().min(1).max(20000) });
export const hasLetterBlanks = (letter: string) => /\[[^\]]*_{2,}[^\]]*\]|\[blank\]/i.test(letter);

export function validateLetterFacts(letter: string, confirmedText: string, documents: string[]) {
  const prose = letter.replace(/\[[^\]]*_{2,}[^\]]*\]/g, "").toLowerCase();
  const allowedNumbers = new Set(confirmedText.match(/\b\d+(?:[.,]\d+)*\b/g) ?? []);
  const newNumbers = (prose.match(/\b\d+(?:[.,]\d+)*\b/g) ?? []).filter((number) => !allowedNumbers.has(number));
  const extraDocuments = documentNames.filter((name) =>
    !documents.includes(name) && prose.includes(name.replace(/_/g, " ")));
  return [
    ...(newNumbers.length ? ["Remove numbers not present in the confirmed facts."] : []),
    ...(extraDocuments.length ? ["Remove documents that were not selected as attached."] : []),
  ];
}

export function ensureMissingBlanks(letter: string, facts: { question: string; answer: string }[], documents: string[]) {
  const missing = facts.filter((fact) => !fact.answer.trim())
    .map((fact) => "[" + fact.question.replace(/[?\[\]]/g, "").toLowerCase() + ": ___]");
  for (const required of factQuestions([])) {
    if (!facts.some((fact) => fact.question === required.question && fact.answer.trim())) {
      missing.push("[" + required.question.replace("?", "").toLowerCase() + ": ___]");
    }
  }
  if (!documents.length) missing.push("[attached documents: ___]");
  return missing.length ? letter.trim() + "\n\nDetails to complete\n" + [...new Set(missing)].join("\n") : letter.trim();
}
