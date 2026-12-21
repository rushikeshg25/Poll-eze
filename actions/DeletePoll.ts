"use server";
import { changeOwnedPoll } from "@/lib/pollMutations";

export const DeletePollAction = async ({ pollId }: { pollId: string }) => {
  const result = await changeOwnedPoll(pollId, "delete");
  if (result.status !== 200) throw new Error("Poll request rejected");
  return { success: true, message: "Poll Deleted" };
};
