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
  const isLessonsBank = bankId === "appeal-lessons" || bankId === "sandbox-lessons";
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
    // Observation history is rebuilt from async operations; synchronous retains
    // do not create the operation records required by Hindsight's history API.
    async: true,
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
export type ObservationHistoryStep = { date: string; olderBelief: string; newerBelief: string; evidenceCount: number | null; evidence: string[] };

type RetryableError = Error & { statusCode?: number; retryAfter?: string | null };

const OBSERVATION_CACHE_TTL_MS = 30_000;
const observationCache = new Map<string, { expiresAt: number; value: Promise<Observation[]> }>();
const historyCache = new Map<string, { expiresAt: number; value: Promise<ObservationHistory> }>();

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

function normalizeHistoryEntry(entry: unknown): ObservationHistoryStep {
  if (typeof entry === "string") {
    try { return normalizeHistoryEntry(JSON.parse(entry)); } catch { return { date: "", olderBelief: "", newerBelief: entry, evidenceCount: null, evidence: [] }; }
  }
  if (!entry || typeof entry !== "object") return { date: "", olderBelief: "", newerBelief: String(entry ?? ""), evidenceCount: null, evidence: [] };
  const record = entry as Record<string, unknown>;
  const firstString = (...keys: string[]) => {
    for (const key of keys) if (typeof record[key] === "string" && record[key]) return record[key] as string;
    return "";
  };
  const olderBelief = firstString("previous_text", "older_belief", "old_text", "previous_belief", "belief_before", "before");
  const newerBelief = firstString("new_text", "text", "belief", "current_text", "newer_belief", "belief_after", "after", "new_observation");
  const date = firstString("created_at", "timestamp", "updated_at", "occurred_at", "observed_at", "operation_timestamp", "date");
  const sourceFacts = Array.isArray(record.source_facts) ? record.source_facts : Array.isArray(record.supporting_facts) ? record.supporting_facts : [];
  const seen = new Set<string>();
  const evidence: string[] = [];
  for (const source of sourceFacts) {
    if (!source || typeof source !== "object") continue;
    const fact = source as Record<string, unknown>;
    const text = typeof fact.text === "string" ? fact.text : "";
    const identity = text;
    if (!text || seen.has(identity)) continue;
    seen.add(identity);
    evidence.push(text);
  }
  const rawCount = record.evidence_count ?? record.proof_count;
  const evidenceCount = typeof rawCount === "number" ? rawCount : sourceFacts.length ? sourceFacts.length : null;
  return { date, olderBelief, newerBelief, evidenceCount, evidence };
}

type ObservationHistory = { entries: ObservationHistoryStep[]; supportingFactsOnly: boolean };

async function fetchObservationHistory(bankId: string, memoryId: string): Promise<ObservationHistory> {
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
    if (entries.length) return { entries: entries.map(normalizeHistoryEntry), supportingFactsOnly: false };

    // Older observations may have been created by synchronous retains, which
    // Hindsight excludes from its operation-based observation history. Their
    // current source facts are still available from the observation detail.
    const observation = await withHindsightRetry(() => getHindsightClient().getMemory(bankId, memoryId));
    const facts = observation.source_memories ?? [];
    return {
      entries: facts.filter((fact): fact is typeof fact & { text: string } => Boolean(fact.text)).map((fact) => ({ date: "", olderBelief: "", newerBelief: "", evidenceCount: null, evidence: [fact.text] })),
      supportingFactsOnly: facts.length > 0,
    };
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

export async function getObservationHistory(bankId: string, memoryId: string): Promise<ObservationHistory> {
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

export async function refreshAppealMentalModel(bankId = "appeal-lessons") {
  const client = getHindsightClient();
  const models = await withHindsightRetry(() => client.listMentalModels(bankId, { detail: "basic", limit: 100 }));
  const model = models.items.find((item) => item.name === "Inauthentic item appeals");
  if (!model) return null;
  return withHindsightRetry(() => client.refreshMentalModel(bankId, model.id));
}
