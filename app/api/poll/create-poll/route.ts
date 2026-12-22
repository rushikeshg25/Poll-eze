import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/db";
import type { PollT } from "@/types/PollData";

export async function POST(req: Request) {
  const body = await req.json();
  const poll = body.poll as PollT;
  const { userId } = await auth();
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const prismaId = await prisma.user.findUnique({
      where: {
        externalId: userId,
      },
      select: {
        externalId: true,
      },
    });
    if (!prismaId) return NextResponse.redirect(new URL("/sign-in", req.url));

    await prisma.poll.create({
      data: {
        PolltotalVotes: 0,
        title: poll.title,
        description: poll.description,
        Duration: Number(poll.Duration),
        options: {
          create: poll.Options.map(({ title }) => ({ title, votes: 0, totalVotes: 0 })),
        },
        user: {
          connect: { externalId: prismaId.externalId },
        },
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Could not create poll" }, { status: 500 });
  }

  return NextResponse.json({ userId }, { status: 200 });
}
