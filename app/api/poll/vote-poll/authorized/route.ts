import { NextResponse } from "next/server";
import { recordVote } from "@/lib/pollMutations";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  try {
    const result = await recordVote(body?.optionId, body?.pollId, "authorized");
    if (result.status !== 200) {
      return NextResponse.json({ error: "Request rejected" }, { status: result.status });
    }
    return NextResponse.json({ success: "Voted" });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
