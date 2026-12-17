import { HindsightClient } from "@vectorize-io/hindsight-client";

const CLOUD_BASE_URL = "https://api.hindsight.ai";
let singleton: HindsightClient | undefined;

export function getHindsightClient(): HindsightClient {
  const apiKey = process.env.HINDSIGHT_API_KEY;
  if (!apiKey) throw new Error("HINDSIGHT_API_KEY is required. Add it to .env.local.");
  singleton ??= new HindsightClient({
    baseUrl: process.env.HINDSIGHT_BASE_URL || CLOUD_BASE_URL,
    apiKey,
  });
  return singleton;
}

export type BankConfiguration = {
  mission: string;
  directives: string[];
  disposition: { skepticism: number; literalism: number; empathy: number };
};

export async function configureBank(bankId: string, config: BankConfiguration) {
  const client = getHindsightClient();
  const isLessonsBank = bankId === "appeal-lessons";
  await client.createBank(bankId, {
    name: isLessonsBank ? "Appeal Lessons" : bankId,
    reflectMission: config.mission,
  });
  await client.updateBankConfig(bankId, {
    reflectMission: config.mission,
    retainMission: isLessonsBank
      ? "Retain short, factual appeal outcome lessons categorized by violation type."
      : "Retain this seller's notices, evidence on file, Plans of Action, and outcomes as factual history.",
    dispositionSkepticism: config.disposition.skepticism,
    dispositionLiteralism: config.disposition.literalism,
    dispositionEmpathy: config.disposition.empathy,
  });

  const directives = await client.listDirectives(bankId, { limit: 100 });
  for (const [index, content] of config.directives.entries()) {
    const name = `Reinstate rule ${index + 1}`;
    const existing = directives.items.find((item) => item.name === name);
    if (existing && existing.content !== content) await client.updateDirective(bankId, existing.id, { content, priority: 100 - index });
    else if (!existing) await client.createDirective(bankId, name, content, { priority: 100 - index });
  }

  if (isLessonsBank) {
    const models = await client.listMentalModels(bankId, { detail: "content", limit: 100 });
    if (!models.items.some((model) => model.name === "Inauthentic item appeals")) {
      await client.createMentalModel(
        bankId,
        "Inauthentic item appeals",
        "What evidence and structure get an inauthentic-item Plan of Action reinstated?",
        { id: "inauthentic-item-appeals", trigger: { refreshAfterConsolidation: true } },
      );
    }
  }
}

export async function retainItem(
  bankId: string,
  content: string,
  options: { context: string; timestamp: string | Date; documentId: string; metadata?: Record<string, string> },
) {
  const result = await withHindsightRetry(() => getHindsightClient().retain(bankId, content, {
    context: options.context,
    timestamp: options.timestamp,
    documentId: options.documentId,
    metadata: options.metadata,
    async: false,
  }));
  invalidateObservationCache(bankId);
  return result;
}

export async function resetBank(bankId: string) {
  return getHindsightClient().deleteBank(bankId).catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "statusCode" in error && error.statusCode === 404) return;
    throw error;
  });
}

export async function recall(bankId: string, query: string) {
  return getHindsightClient().recall(bankId, query, { maxTokens: 4096, budget: "mid" });
}

export async function reflect(bankId: string, query: string) {
  return getHindsightClient().reflect(bankId, query, { budget: "high", includeFacts: true });
}

type RawObservationHistory = { history?: unknown[]; items?: unknown[]; entries?: unknown[] };
export type Observation = { id: string; bank: string; belief: string; evidence_count: number; updated_at?: string | null };

type RetryableError = Error & { statusCode?: number; retryAfter?: string | null };

const OBSERVATION_CACHE_TTL_MS = 30_000;
const observationCache = new Map<string, { expiresAt: number; value: Promise<Observation[]> }>();
const historyCache = new Map<string, { expiresAt: number; value: Promise<string[]> }>();

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function retryAfterMs(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

export async function withHindsightRetry<T>(operation: () => Promise<T>): Promise<T> {
  for (let retries = 0; ; retries += 1) {
    try {
      return await operation();
    } catch (error) {
      const retryable = error as RetryableError;
      if (retryable.statusCode !== 429 || retries >= 3) throw error;
      await pause(retryAfterMs(retryable.retryAfter) ?? 500 * 2 ** retries);
    }
  }
}

function cached<T>(cache: Map<string, { expiresAt: number; value: Promise<T> }>, key: string, load: () => Promise<T>): Promise<T> {
  const current = cache.get(key);
  if (current && current.expiresAt > Date.now()) return current.value;
  const value = load().catch((error) => {
    if (cache.get(key)?.value === value) cache.delete(key);
    throw error;
  });
  cache.set(key, { expiresAt: Date.now() + OBSERVATION_CACHE_TTL_MS, value });
  return value;
}

export function invalidateObservationCache(bankId: string) {
  observationCache.delete(bankId);
  for (const key of historyCache.keys()) if (key.startsWith(`${bankId}:`)) historyCache.delete(key);
}

function formatHistoryEntry(entry: unknown): string {
  if (typeof entry === "string") {
    try { return formatHistoryEntry(JSON.parse(entry)); } catch { return entry; }
  }
  if (!entry || typeof entry !== "object") return String(entry ?? "");
  const record = entry as Record<string, unknown>;
  const lines: string[] = [];
  const previousText = typeof record.previous_text === "string" ? record.previous_text : "";
  if (previousText) lines.push(`Observation: ${previousText}`);

  const sourceFacts = Array.isArray(record.source_facts) ? record.source_facts : Array.isArray(record.supporting_facts) ? record.supporting_facts : [];
  const seen = new Set<string>();
  for (const source of sourceFacts) {
    if (!source || typeof source !== "object") continue;
    const fact = source as Record<string, unknown>;
    const text = typeof fact.text === "string" ? fact.text : "";
    const context = typeof fact.context === "string" ? fact.context : "";
    const identity = `${text}\u0000${context}`;
    if (!text || seen.has(identity)) continue;
    seen.add(identity);
    const details = context.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
      const [rawKey, ...rest] = part.split("=");
      if (!rest.length) return part;
      const key = rawKey.trim().replace(/_/g, " ");
      let value = rest.join("=").trim();
      if (key === "evidence") value = value.replace(/^Evidence checklist in the draft:\s*/i, "Checklist: ");
      return `${key[0].toUpperCase()}${key.slice(1)}: ${value}`;
    });
    lines.push(`Supporting fact: ${text}${details.length ? `\n${details.map((detail) => `  - ${detail}`).join("\n")}` : ""}`);
  }
  if (!lines.length && typeof record.text === "string") lines.push(record.text);
  return lines.length ? lines.join("\n\n") : JSON.stringify(entry, null, 2);
}

async function fetchObservationHistory(bankId: string, memoryId: string): Promise<string[]> {
  const baseUrl = process.env.HINDSIGHT_BASE_URL || CLOUD_BASE_URL;
  return withHindsightRetry(async () => {
    const response = await fetch(`${baseUrl}/v1/default/banks/${encodeURIComponent(bankId)}/memories/${encodeURIComponent(memoryId)}/history`, {
      headers: { Authorization: `Bearer ${process.env.HINDSIGHT_API_KEY}` }, cache: "no-store",
    });
    if (response.status === 429) {
      const error = new Error("Hindsight observation history is rate limited.") as RetryableError;
      error.statusCode = 429;
      error.retryAfter = response.headers.get("retry-after");
      throw error;
    }
    if (!response.ok) throw new Error(`Hindsight observation history request failed (${response.status}).`);
    const payload = await response.json() as RawObservationHistory | unknown[];
    const entries = Array.isArray(payload) ? payload : (payload.history ?? payload.items ?? payload.entries ?? [payload]);
    return entries.map(formatHistoryEntry);
  });
}

export async function listObservations(bankId: string): Promise<Observation[]> {
  return cached(observationCache, bankId, () => withHindsightRetry(async () => {
    const result = await getHindsightClient().listMemories(bankId, { type: "observation", limit: 1000, offset: 0 });
    return result.items.map((item) => ({
      id: item.id, bank: bankId, belief: item.text ?? "", evidence_count: item.proof_count ?? 0,
      updated_at: item.updated_at ?? null,
    }));
  }));
}

export async function getObservationHistory(bankId: string, memoryId: string): Promise<string[]> {
  return cached(historyCache, `${bankId}:${memoryId}`, () => fetchObservationHistory(bankId, memoryId));
}

export async function getMentalModel(bankId: string, name = "Inauthentic item appeals") {
  const models = await withHindsightRetry(() => getHindsightClient().listMentalModels(bankId, { detail: "content", limit: 100 }));
  return models.items.find((model) => model.name === name)?.content ?? "No mental model has been created yet.";
}

export async function listRecentlyRetained(bankId: string, limit = 5) {
  const result = await withHindsightRetry(() => getHindsightClient().listMemories(bankId, { type: "experience", limit: 100, offset: 0 }));
  return result.items
    .sort((a, b) => (b.mentioned_at ?? "").localeCompare(a.mentioned_at ?? ""))
    .slice(0, limit)
    .map((item) => item.text);
}

export async function refreshAppealMentalModel() {
  const client = getHindsightClient();
  const models = await withHindsightRetry(() => client.listMentalModels("appeal-lessons", { detail: "basic", limit: 100 }));
  const model = models.items.find((item) => item.name === "Inauthentic item appeals");
  if (!model) return null;
  return withHindsightRetry(() => client.refreshMentalModel("appeal-lessons", model.id));
}
