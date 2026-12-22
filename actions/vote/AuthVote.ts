"use server";
import { recordVote } from "@/lib/pollMutations";

export const AuthVote = async ({ optionId, pollId }: { optionId: string; pollId: string }) => {
  const result = await recordVote(optionId, pollId, "authorized");
  if (result.status !== 200) throw new Error("Poll request rejected");
  return { success: "success" };
};
