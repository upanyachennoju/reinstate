import { NextResponse } from "next/server";
import { newSellerSchema } from "@/lib/intake-schema";
import { repository } from "@/lib/repository";
import { getActiveWorkspaceId } from "@/lib/workspace";

export async function GET(request: Request) {
  try {
    const workspace = getActiveWorkspaceId(new URL(request.url).searchParams.get("workspace_id"));
    if (workspace !== "sandbox") return NextResponse.json({ sellers: [] });
    return NextResponse.json({ sellers: await repository(workspace).sellers() });
  } catch {
    return NextResponse.json({ message: "Could not load sellers." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (getActiveWorkspaceId(body.workspace_id) !== "sandbox") return NextResponse.json({ message: "Demo is read-only." }, { status: 400 });
    const parsed = newSellerSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ message: "Enter a seller name and category." }, { status: 400 });
    const seller = await repository("sandbox").createSeller(parsed.data.name, parsed.data.category, parsed.data.documents);
    return NextResponse.json({ seller });
  } catch {
    return NextResponse.json({ message: "Could not save the seller." }, { status: 503 });
  }
}
