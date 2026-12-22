"use server";
import { revalidatePath } from "next/cache";
import { changeOwnedPoll } from "@/lib/pollMutations";

export const resetPoll = async (pollId: string) => {
  const result = await changeOwnedPoll(pollId, "reset");
  if (result.status !== 200) throw new Error("Poll request rejected");
  revalidatePath("/all-polls");
};
