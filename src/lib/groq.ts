import { z } from "zod";

const MODELS = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b"] as const;
const GROQ_REQUEST_TIMEOUT_MS = 12_000;
type Message = { role: "system" | "user" | "assistant"; content: string };
const MAX_429_RETRIES = 1;
const MAX_INLINE_429_WAIT_MS = 2_000;

class GroqRateLimitError extends Error {
  statusCode = 429;
  retryAfter: string | null = null;
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function retryAfterDelay(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

async function errorDetail(response: Response): Promise<string> {
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw);
    return parsed?.error?.message ?? parsed?.message ?? "";
  } catch { return raw.slice(0, 300); }
}

function parseJsonText(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(trimmed); } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("Groq returned invalid JSON.");
  }
}

async function requestCompletion(messages: Message[], preferredModel: typeof MODELS[number]): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is required. Add it to .env.local.");
  let lastError: unknown;
  const models = preferredModel === MODELS[0] ? MODELS : [preferredModel, MODELS[0]] as const;
  for (const model of models) {
    for (let retry = 0; retry <= MAX_429_RETRIES; retry += 1) {
      try {
        const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages, temperature: 0.2, response_format: { type: "json_object" } }),
          signal: AbortSignal.timeout(GROQ_REQUEST_TIMEOUT_MS),
        });
        if (response.status === 429) {
          const detail = await errorDetail(response);
          const retryDelay = retryAfterDelay(response.headers.get("retry-after")) ?? 500 * 2 ** retry;
          if (retry < MAX_429_RETRIES && retryDelay <= MAX_INLINE_429_WAIT_MS) {
            await wait(retryDelay);
            continue;
          }
          const rateLimitError = new GroqRateLimitError(`Groq ${model} request was rate limited (429).${detail ? ` ${detail}` : ""}`);
          rateLimitError.retryAfter = response.headers.get("retry-after");
          lastError = rateLimitError;
          break;
        }
        if (!response.ok) throw new Error(`Groq ${model} request failed (${response.status}).${await errorDetail(response)}`);
        const payload = await response.json();
        const content = payload.choices?.[0]?.message?.content;
        if (typeof content !== "string") throw new Error(`Groq ${model} returned no message content.`);
        return content;
      } catch (error) {
        lastError = error;
        break;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Groq request failed.");
}

export async function completeValidated<T>(schema: z.ZodType<T>, messages: Message[]): Promise<T> {
  let lastContent = "";
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const retryMessages = attempt === 0 ? messages : [
      ...messages,
      { role: "assistant" as const, content: lastContent },
      { role: "user" as const, content: `Your previous response did not match the required JSON schema. Correct it and return JSON only. Validation error: ${lastError instanceof Error ? lastError.message : "invalid output"}` },
    ];
    lastContent = await requestCompletion(retryMessages, attempt === 0 ? MODELS[0] : MODELS[1]);
    try { return schema.parse(parseJsonText(lastContent)); }
    catch (error) { lastError = error; }
  }
  // Last-resort plain JSON parsing after the single structured-output retry.
  try { return schema.parse(JSON.parse(lastContent)); }
  catch (error) { throw new Error(`Groq output failed schema validation after one retry: ${error instanceof Error ? error.message : "invalid output"}`); }
}
