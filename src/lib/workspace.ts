export type WorkspaceId = "demo" | "sandbox";

// Workspace selection is explicit in this shared, account-free build.
export function getActiveWorkspaceId(value: unknown = "demo"): WorkspaceId {
  if (value !== "demo" && value !== "sandbox") throw new Error("Unknown workspace.");
  return value;
}

export function lessonBank(workspace: WorkspaceId) {
  return workspace === "demo" ? "appeal-lessons" : "sandbox-lessons";
}
