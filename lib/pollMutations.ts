import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";

function validId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export async function changeOwnedPoll(pollId: unknown, operation: "delete" | "reset") {
  const { userId } = await auth();
  if (!userId) return { status: 401 };
  if (!validId(pollId)) return { status: 400 };

  return prisma.$transaction(async (tx) => {
    const poll = await tx.poll.findFirst({
      where: { id: pollId, user: { externalId: userId } },
      select: { id: true },
    });
    if (!poll) return { status: 404 };
    await tx.vote.deleteMany({ where: { Pvote: pollId } });
    if (operation === "delete") {
      await tx.option.deleteMany({ where: { PollId: pollId } });
      await tx.poll.delete({ where: { id: pollId } });
    } else {
      await tx.option.updateMany({
        where: { PollId: pollId },
        data: { votes: 0, totalVotes: 0 },
      });
      await tx.poll.update({
        where: { id: pollId },
        data: { PolltotalVotes: 0, resetTime: new Date() },
      });
    }
    return { status: 200, userId };
  }, { isolationLevel: "Serializable" });
}

export async function recordVote(optionId: unknown, pollId: unknown, mode: "public" | "authorized") {
  const userId = mode === "authorized" ? (await auth()).userId : null;
  if (mode === "authorized" && !userId) return { status: 401 };
  if (!validId(optionId) || (mode === "authorized" && !validId(pollId))) {
    return { status: 400 };
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const option = await tx.option.findFirst({
        where: { id: optionId, PollId: mode === "authorized" ? pollId as string : undefined },
      });
      if (!option) return { status: 404 };
      const id = option.PollId;
      if (userId) {
        const previous = await tx.vote.findFirst({ where: { userId, Pvote: id } });
        if (previous) return { status: 409 };
        await tx.vote.create({ data: { option: optionId, userId, Pvote: id } });
      }
      await tx.option.update({ where: { id: optionId }, data: { votes: { increment: 1 } } });
      await tx.poll.update({ where: { id }, data: { PolltotalVotes: { increment: 1 } } });
      await tx.option.updateMany({ where: { PollId: id }, data: { totalVotes: { increment: 1 } } });
      return { status: 200, option };
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") {
      return { status: 409 };
    }
    throw error;
  }
}
