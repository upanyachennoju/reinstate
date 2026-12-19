import { z } from "zod";

const PRIMARY = "openai/gpt-oss-20b";
const BACKUP = "qwen/qwen3.8-27b";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
type Message = { role: "system" | "user" | "assistant"; content: string };
export type ModelStatus = (message: string) => void;

function retryDelay(value: string | null, retry: number) {
  if (value) {
    const seconds = Number(value);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
    if (Number.isFinite(ms)) return Math.min(20_000, Math.max(0, ms));
  }
  return 1000 * 2 ** retry;
}

function parseJson(raw: string): unknown {
  const clean = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(clean);
}

async function requestCompletion(messages: Message[], status?: ModelStatus, correctionModel?: string) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error("GROQ_API_KEY is required.");
  let retries = 0;
  let totalWait = 0;
  for (const model of correctionModel ? [correctionModel] : [PRIMARY, BACKUP]) {
    const limit = model === PRIMARY && !correctionModel ? 3 : 0;
    for (let attempt = 0; attempt <= limit; attempt++) {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model, messages, temperature: 0.2, max_tokens: 2048,
          ...(model === PRIMARY ? { reasoning_effort: "low" } : {}),
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (response.status === 429) {
        if (attempt < limit) {
          const delay = retryDelay(response.headers.get("retry-after"), attempt);
          status?.(`Model is busy, retrying (attempt ${attempt + 1} of 3)...`);
          retries++; totalWait += delay;
          await wait(delay);
          continue;
        }
        if (model === PRIMARY && !correctionModel) {
          status?.("Switching to backup model...");
          continue;
        }
        const error = Object.assign(new Error("Models are busy. Please try generating again shortly."), { statusCode: 429, retryAfter: response.headers.get("retry-after") });
        console.info("[groq]", { model, retries, totalWaitMs: totalWait, inputTokens: null, outputTokens: null, status: 429 });
        throw error;
      }
      if (!response.ok) throw new Error(`Groq ${model} request failed (${response.status}).`);
      const payload = await response.json();
      console.info("[groq]", { model, retries, totalWaitMs: totalWait, inputTokens: payload.usage?.prompt_tokens ?? null, outputTokens: payload.usage?.completion_tokens ?? null });
      const content = payload.choices?.[0]?.message?.content;
      if (typeof content !== "string") throw new Error("Groq returned no message content.");
      return { content, model };
    }
  }
  throw new Error("Groq request failed.");
}

export async function completeValidated<T>(schema: z.ZodType<T>, messages: Message[], status?: ModelStatus): Promise<T> {
  const first = await requestCompletion(messages, status);
  let content = first.content;
  try { return schema.parse(parseJson(content)); }
  catch (error) {
    const corrected = await requestCompletion([
      ...messages,
      { role: "assistant", content },
      { role: "user", content: `Correct the JSON to match the required schema. Validation error: ${error instanceof Error ? error.message : "invalid JSON"}` },
    ], status, first.model);
    content = corrected.content;
    return schema.parse(parseJson(content));
  }
}
