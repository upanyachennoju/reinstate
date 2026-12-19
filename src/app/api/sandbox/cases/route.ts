import { NextResponse } from "next/server";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId } from "@/lib/workspace";

export async function GET(request: Request) {
  try {
    const workspace = getActiveWorkspaceId(new URL(request.url).searchParams.get("workspace_id") ?? "sandbox");
    if (workspace !== "sandbox") return NextResponse.json({}, { status: 400 });
    const repo = repository(workspace);
    const [cases, sellers] = await Promise.all([repo.cases(), repo.sellers()]);
    return NextResponse.json({ cases, sellers });
  } catch {
    return NextResponse.json({ message: "Sandbox storage is unavailable. Check the Supabase setup." }, { status: 503 });
  }
}
