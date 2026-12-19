import "server-only";
import { randomUUID } from "node:crypto";
import { getSupabase } from "./supabase";
import type { WorkspaceId } from "./workspace";
import type { ViolationType } from "./suspension-parser";
import type { FactAnswer } from "./case-facts";

export type SellerRow = { id: string; slug: string; name: string; category: string; evidenceOnFile: string[] };
export type CaseFields = {
  seller_id: string; notice_text: string; asin: string | null; product: string | null;
  notice_date: string | null; complaint_count: number | null; violation_type: ViolationType;
};
const unwrap = <T>(result: { data: T | null; error: unknown }): T => {
  if (result.error) throw result.error;
  if (result.data === null) throw new Error("No data returned.");
  return result.data;
};

// All queries carry the selected workspace, including writes and related rows.
export function repository(workspace: WorkspaceId) {
  const db = () => getSupabase();
  return {
    async sellers(): Promise<SellerRow[]> {
      const [sellers, documents] = await Promise.all([
        db().from("sellers").select("id,slug,name,category").eq("workspace_id", workspace).order("name"),
        db().from("documents").select("seller_id,name").eq("workspace_id", workspace),
      ]);
      const rows = unwrap(sellers);
      const docs = unwrap(documents);
      return rows.map((seller) => ({ ...seller, evidenceOnFile: docs.filter((doc) => doc.seller_id === seller.id).map((doc) => doc.name) }));
    },
    async seller(id: string) {
      return (await this.sellers()).find((seller) => seller.id === id) ?? null;
    },
    async createSeller(name: string, category: string, documents: string[]) {
      const id = randomUUID();
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "seller";
      const uniqueSlug = slug + "-" + id.slice(0, 8);
      unwrap(await db().from("sellers").insert({ workspace_id: workspace, id, slug: uniqueSlug, name, category }).select("id").single());
      if (documents.length) {
        const result = await db().from("documents").insert([...new Set(documents)].map((name) => ({ workspace_id: workspace, seller_id: id, name })));
        if (result.error) {
          await db().from("sellers").delete().eq("workspace_id", workspace).eq("id", id);
          throw result.error;
        }
      }
      return { id, slug: uniqueSlug, name, category, evidenceOnFile: [...new Set(documents)] };
    },
    async createCase(fields: CaseFields) {
      return unwrap<{ id: string }>(await db().from("cases").insert({ ...fields, workspace_id: workspace }).select("id").single()).id;
    },
    async addUpload(caseId: string, path: string, name: string) {
      const result = await db().from("uploads").insert({ workspace_id: workspace, case_id: caseId, object_path: path, original_name: name });
      if (result.error) throw result.error;
    },
    async removeCase(id: string) {
      const result = await db().from("cases").delete().eq("workspace_id", workspace).eq("id", id);
      if (result.error) throw result.error;
    },
    async cases() {
      return unwrap(await db().from("cases").select("*").eq("workspace_id", workspace).order("created_at", { ascending: false }));
    },
    async case(id: string) {
      const result = await db().from("cases").select("*").eq("workspace_id", workspace).eq("id", id).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
    async addOutcome(fields: {
      id: string; case_id: string | null; case_ref: string; attempt: number; result: string; reason: string;
      poa: unknown; style: string; sent_style: string; attached_evidence: string[]; filed_at: string | null; decided_at: string | null;
    }) {
      return unwrap<{ id: string; created_at: string }>(await db().from("outcomes")
        .upsert({ ...fields, workspace_id: workspace }, { onConflict: "workspace_id,id" }).select("id,created_at").single());
    },
    async facts(ref: string): Promise<FactAnswer[]> {
      const result = await db().from("case_facts").select("facts").eq("workspace_id", workspace).eq("case_ref", ref).maybeSingle();
      if (result.error) throw result.error;
      return result.data?.facts ?? [];
    },
    async saveFacts(ref: string, facts: FactAnswer[]) {
      const result = await db().from("case_facts").upsert(
        { workspace_id: workspace, case_ref: ref, facts, updated_at: new Date().toISOString() },
        { onConflict: "workspace_id,case_ref" },
      );
      if (result.error) throw result.error;
    },
    async saveLetter(ref: string, attempt: number, body: string, rejection: string | null) {
      return unwrap<{ id: string }>(await db().from("letters").insert({
        workspace_id: workspace, case_ref: ref, attempt, body, rejection_message: rejection,
      }).select("id").single()).id;
    },
    async latestLetter(ref: string): Promise<{ id: string; body: string; attempt: number; rejection_message: string | null } | null> {
      const result = await db().from("letters").select("id,body,attempt,rejection_message")
        .eq("workspace_id", workspace).eq("case_ref", ref).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
    async latestOutcome(ref: string): Promise<{ result: string; attempt: number } | null> {
      const result = await db().from("outcomes").select("result,attempt")
        .eq("workspace_id", workspace).eq("case_ref", ref).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
    async updateLetter(ref: string, id: string, body: string) {
      const result = await db().from("letters").update({ body }).eq("workspace_id", workspace).eq("case_ref", ref).eq("id", id).select("id").single();
      if (result.error) throw result.error;
    },
    async resultRows() {
      const rows: any[] = [];
      for (let offset = 0; ; offset += 500) {
        const page = unwrap<any[]>(await db().from("outcomes")
          .select("id,case_ref,case_id,result,style,sent_style,filed_at,decided_at,created_at")
          .eq("workspace_id", workspace).order("created_at").range(offset, offset + 499));
        rows.push(...page);
        if (page.length < 500) return rows;
      }
    },
  };
}
