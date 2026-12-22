import type { WebhookEvent } from "@clerk/nextjs/server";
import { Webhook } from "svix";
import { prisma } from "@/lib/db";

const webhookSecret = process.env.WEBHOOK_SECRET || ``;

async function validateRequest(request: Request) {
  const payloadString = await request.text();
  const headerPayload = request.headers;

  const svixHeaders = {
    "svix-id": headerPayload.get("svix-id")!,
    "svix-timestamp": headerPayload.get("svix-timestamp")!,
    "svix-signature": headerPayload.get("svix-signature")!,
  };
  const wh = new Webhook(webhookSecret);
  return wh.verify(payloadString, svixHeaders) as WebhookEvent;
}

export async function POST(request: Request) {
  if (!webhookSecret) return new Response("Webhook unavailable", { status: 500 });
  const payload = await validateRequest(request).catch(() => null);
  if (!payload) return new Response("Invalid signature", { status: 400 });

  if (payload.type === "user.deleted") {
    if (payload.data.id) {
      const externalId = payload.data.id;
      // Polls require an owner. Clear profile data without cascading into shared polls.
      await prisma.$transaction([
        prisma.user.deleteMany({ where: { externalId, polls: { none: {} } } }),
        prisma.user.updateMany({
          where: { externalId },
          data: { firstName: null, lastName: null, email: null },
        }),
      ]);
    }
  } else if (payload.type === "user.created" || payload.type === "user.updated") {
    const { id, first_name, last_name, email_addresses, primary_email_address_id } = payload.data;
    const primary = email_addresses.find((address) => address.id === primary_email_address_id);
    const profile = {
      firstName: first_name,
      lastName: last_name,
      email: primary?.email_address ?? email_addresses[0]?.email_address ?? null,
    };
    await prisma.user.upsert({
      where: { externalId: id },
      update: profile,
      create: { ...profile, externalId: id },
    });
  }
  return Response.json({ message: "Received" });
}
