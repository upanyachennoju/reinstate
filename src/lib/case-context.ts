import "server-only";
import notices from "../../data/notices.json";
import { repository } from "./repository";
import { workspaceSeller } from "./workspace-memory";
import type { WorkspaceId } from "./workspace";

export async function caseContext(workspace: WorkspaceId, ref: string, sellerId?: string) {
  if (workspace === "demo") {
    const notice = notices.find((item) => item.id === ref);
    if (!notice || (sellerId && sellerId !== notice.bank && sellerId !== notice.seller)) return null;
    const seller = await workspaceSeller(workspace, notice.bank);
    return seller ? { id: ref, seller, noticeText: notice.body, asin: notice.asin, product: notice.product, violationType: notice.violation_type } : null;
  }
  const record = await repository(workspace).case(ref);
  if (!record || (sellerId && record.seller_id !== sellerId)) return null;
  const seller = await workspaceSeller(workspace, record.seller_id);
  return seller ? { id: ref, seller, noticeText: record.notice_text as string, asin: record.asin as string | null,
    product: record.product as string | null, violationType: record.violation_type as string } : null;
}
