import type { HindsightClient } from "@vectorize-io/hindsight-client";
import type { WorkspaceId } from "./workspace";
import type { ViolationType } from "./suspension-parser";

type Reflection = Awaited<ReturnType<HindsightClient["reflect"]>>;
const TTL_MS = 60_000;
const entries = new Map<string, { expires: number; promise: Promise<Reflection> }>();

export function cachedReflection(workspace: WorkspaceId, type: ViolationType, load: () => Promise<Reflection>) {
  const key = workspace + ":" + type;
  const current = entries.get(key);
  if (current && current.expires > Date.now()) return current.promise;
  const promise = load().catch((error) => {
    if (entries.get(key)?.promise === promise) entries.delete(key);
    throw error;
  });
  entries.set(key, { expires: Date.now() + TTL_MS, promise });
  return promise;
}

export function invalidateReflection(workspace: WorkspaceId, type: ViolationType) {
  entries.delete(workspace + ":" + type);
}
