"use server";
import { recordVote } from "@/lib/pollMutations";

export const votePublicPoll = async ({ optionId }: { optionId: string }) => {
  const result = await recordVote(optionId, undefined, "public");
  if (result.status !== 200) throw new Error("Poll request rejected");
  return { success: "success" };
};
