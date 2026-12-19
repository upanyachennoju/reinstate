import type { WorkspaceId } from "@/lib/workspace";

export function WorkspaceSwitch({ workspace }: { workspace: WorkspaceId }) {
  return <div className="workspace-switch" role="group" aria-label="Workspaces">
    <a href="/demo" aria-current={workspace === "demo" ? "page" : undefined}>Demo workspace</a>
    <a href="/sandbox" aria-current={workspace === "sandbox" ? "page" : undefined}>Sandbox</a>
  </div>;
}
