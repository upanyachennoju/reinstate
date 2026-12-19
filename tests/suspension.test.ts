import test from "node:test";
import assert from "node:assert/strict";
import { parseNoticePatterns, parseSuspension } from "../src/lib/suspension-parser";
import { cachedReflection, invalidateReflection } from "../src/lib/reflection-cache";

test("notice fields and clear keywords are read without Groq", async () => {
  const text = "Product: Desk lamp\nASIN B0ABC12345\n2026-12-19\n3 complaints about inauthentic items";
  const parsed = parseNoticePatterns(text);
  assert.equal(parsed.asin.value, "B0ABC12345");
  assert.equal(parsed.product.value, "Desk lamp");
  assert.equal(parsed.date.value, "2026-12-19");
  assert.equal(parsed.complaintCount.value, 3);
  assert.equal((await parseSuspension(text)).violationType.value, "inauthentic");
});

test("ambiguous keywords leave the type for review", () => {
  assert.equal(parseNoticePatterns("used as new and trademark complaint").violationType.value, null);
  assert.equal(parseNoticePatterns("No recognizable fields").asin.value, null);
});

test("reflections are scoped by workspace and type and can be invalidated", async () => {
  let loads = 0;
  type Load = Parameters<typeof cachedReflection>[2];
  const load = (async () => ({ text: String(++loads) })) as unknown as Load;
  const first = await cachedReflection("demo", "inauthentic", load);
  assert.equal(await cachedReflection("demo", "inauthentic", load), first);
  await cachedReflection("sandbox", "inauthentic", load);
  await cachedReflection("demo", "used_as_new", load);
  assert.equal(loads, 3);
  invalidateReflection("demo", "inauthentic");
  await cachedReflection("demo", "inauthentic", load);
  await cachedReflection("sandbox", "inauthentic", load);
  assert.equal(loads, 4);
});
