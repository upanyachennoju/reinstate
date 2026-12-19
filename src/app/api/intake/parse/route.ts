import { NextResponse } from "next/server";
import { parseSuspension } from "@/lib/suspension-parser";
import { getActiveWorkspaceId } from "@/lib/workspace";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (getActiveWorkspaceId(body.workspace_id) !== "sandbox") return NextResponse.json({}, { status: 400 });
    const text = typeof body.text === "string" ? body.text.slice(0, 120000) : "";
    return NextResponse.json(await parseSuspension(text));
  } catch {
    return NextResponse.json({ unreadable: true });
  }
}
