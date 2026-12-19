import test from "node:test";
import assert from "node:assert/strict";
import { summarizeResults, type ResultRecord } from "../src/lib/results";

test("results use recorded dates and styles, excluding unknown durations", () => {
  const base = { sellerId: "s", sellerName: "Seller" };
  const rows: ResultRecord[] = [
    { ...base, id: "1", result: "reinstated", style: "structured_poa", filedAt: "2026-01-01", decidedAt: "2026-01-05" },
    { ...base, id: "2", result: "rejected", style: "generic_template", filedAt: null, decidedAt: "2026-01-10" },
    { ...base, id: "3", result: "rejected", style: "structured_poa", filedAt: null, decidedAt: null },
  ];
  const summary = summarizeResults(rows);
  assert.equal(summary.appealsFiled, 3);
  assert.equal(summary.reinstated, 1);
  assert.equal(summary.averageDays, 4);
  assert.equal(summary.durationCount, 1);
  assert.equal(summary.genericRate, 0);
  assert.equal(summary.structuredRate, 0.5);
  assert.deepEqual(summary.overTime, [{ month: "2026-01", count: 2, rate: 0.5 }]);
  assert.equal(summarizeResults([]).averageDays, null);
});
