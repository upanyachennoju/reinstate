import { NextResponse } from "next/server";
import { baseMemory, sellers } from "@/lib/mock-data";
export async function GET(request: Request) {
  const seller = new URL(request.url).searchParams.get("seller");
  return NextResponse.json({ seller: sellers.find((item) => item.id === seller)?.name ?? "All sellers", ...baseMemory, consolidating: false });
}
