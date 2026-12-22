import { NextResponse } from "next/server";
import { recordVote } from "@/lib/pollMutations";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  try {
    const result = await recordVote(body?.optionId, undefined, "public");
    if (!("option" in result)) {
      return NextResponse.json({ error: "Request rejected" }, { status: result.status });
    }
    return NextResponse.json({ option: result.option });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
