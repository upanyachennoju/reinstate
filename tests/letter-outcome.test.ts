import test from "node:test";
import assert from "node:assert/strict";
import { ensureMissingBlanks, hasLetterBlanks, validateLetterFacts } from "../src/lib/letter";
import { buildOutcomeMemory, decisionDays } from "../src/lib/outcome-memory";

test("missing facts and documents remain visible", () => {
  const letter = ensureMissingBlanks("Dear Amazon", [], []);
  assert.equal(hasLetterBlanks(letter), true);
  assert.match(letter, /attached documents/);
  assert.equal(hasLetterBlanks("Dear Amazon\nThank you"), false);
});

test("letter checks reject unsupported numbers and documents", () => {
  assert.equal(validateLetterFacts("We checked 42 units and attached a supplier invoice.", "12 units", []).length, 2);
  assert.deepEqual(validateLetterFacts("We checked 12 units.", "12 units", []), []);
});

test("outcome memory contains sent evidence and a decision duration", () => {
  const days = decisionDays("2026-12-01", "2026-12-04");
  const memory = buildOutcomeMemory({ seller: "Test seller", violationType: "inauthentic",
    asin: "B0ABC12345", product: null, attempt: 2, style: "structured_poa", result: "rejected",
    documents: ["supplier_invoice"], reason: "More detail requested", days });
  assert.equal(days, 3);
  assert.match(memory.content, /Outcome: rejected after 3 days/);
  assert.match(memory.context, /evidence=supplier_invoice/);
  assert.equal(decisionDays(null, "2026-12-04"), null);
});
