/**
 * Seeds Hindsight from data/seed_items.json and data/bank_config.json.
 * Run: npx tsx scripts/seed.ts [--reset]
 *
 * NOTE FOR THE CODING AGENT: this file depends on three helpers in src/lib/hindsight.ts
 * that you must write AFTER reading the Hindsight docs (Memory Banks, Retain APIs).
 * Do not guess method names. Expected helper signatures:
 *   configureBank(bankId, { mission, directives, disposition })
 *   retainItem(bankId, content, { context, timestamp, documentId })   // use documentId/idempotency key if the API supports it
 *   resetBank(bankId)                                                 // delete + recreate, for re-running the demo
 */
import fs from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { configureBank, retainItem, resetBank } from "../src/lib/hindsight";

const dir = path.join(process.cwd(), "data");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));

async function main() {
  loadEnvConfig(process.cwd());
  const cfg = read("bank_config.json");
  const items = read("seed_items.json") as {
    bank: string; content: string; context: string; timestamp: string; source_id: string;
  }[];

  if (process.argv.includes("--reset")) {
    for (const b of cfg.banks) await resetBank(b);
  }

  for (const b of cfg.banks) {
    const c = b === "appeal-lessons" ? cfg.appeal_lessons : cfg.seller_bank_template;
    await configureBank(b, { mission: c.mission, directives: c.directives, disposition: c.disposition });
  }

  // items are sorted chronologically, so observations form in the right order.
  let n = 0;
  for (const it of items) {
    await retainItem(it.bank, it.content, { context: it.context, timestamp: it.timestamp, documentId: it.source_id });
    if (++n % 10 === 0) console.log(`retained ${n}/${items.length}`);
  }
  console.log(`done: ${items.length} items. Wait for consolidation before the demo (check the Operations API).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
