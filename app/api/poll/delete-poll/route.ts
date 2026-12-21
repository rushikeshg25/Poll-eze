import { NextResponse } from "next/server";
import { changeOwnedPoll } from "@/lib/pollMutations";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  try {
    const result = await changeOwnedPoll(body?.pollId, "delete");
    if (!("userId" in result)) {
      return NextResponse.json({ error: "Request rejected" }, { status: result.status });
    }
    return NextResponse.json({ userId: result.userId });
  } catch {
    return NextResponse.json({ error: "Request failed" }, { status: 500 });
  }
}
