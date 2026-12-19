import "server-only";
import { sellers } from "./mock-data";
import { repository } from "./repository";
import { configureBank } from "./hindsight";
import { lessonBank, type WorkspaceId } from "./workspace";
import config from "../../data/bank_config.json";

export async function workspaceSeller(workspace: WorkspaceId, id: string) {
  if (workspace === "demo") {
    return sellers.find((seller) => seller.id === id || seller.sourceId === id) ?? null;
  }
  const seller = await repository(workspace).seller(id);
  return seller ? {
    ...seller, sourceId: seller.id, bank: "sandbox-seller-" + seller.slug,
  } : null;
}

const ready = new Map<string, Promise<void>>();
export async function ensureWorkspaceBanks(workspace: WorkspaceId, sellerBank: string) {
  if (workspace === "demo") return;
  const lessons = lessonBank(workspace);
  async function ensure(bank: string, settings: typeof config.seller_bank_template) {
    let promise = ready.get(bank);
    if (!promise) {
      promise = configureBank(bank, settings).then(() => undefined).catch((error) => {
        ready.delete(bank); throw error;
      });
      ready.set(bank, promise);
    }
    await promise;
  }
  await Promise.all([ensure(sellerBank, config.seller_bank_template), ensure(lessons, config.appeal_lessons)]);
}
