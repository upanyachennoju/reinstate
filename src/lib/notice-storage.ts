import "server-only";
import { randomUUID } from "node:crypto";
import { getSupabase, noticeBucket } from "./supabase";
import { MAX_NOTICE_BYTES, noticeExtension } from "./notice-file";

export async function storeNoticeOriginal(file: File) {
  const extension = noticeExtension(file.name);
  if (!extension || file.size > MAX_NOTICE_BYTES || !file.size) throw new Error("Unsupported notice file.");
  const path = "sandbox/" + randomUUID() + "." + extension;
  const { error } = await getSupabase().storage.from(noticeBucket()).upload(path, await file.arrayBuffer(), {
    contentType: extension === "pdf" ? "application/pdf" : extension === "eml" ? "message/rfc822" : "text/plain",
  });
  if (error) throw error;
  return path;
}

export async function removeNoticeOriginal(path: string) {
  if (!path.startsWith("sandbox/")) throw new Error("Invalid notice path.");
  const { error } = await getSupabase().storage.from(noticeBucket()).remove([path]);
  if (error) throw error;
}
