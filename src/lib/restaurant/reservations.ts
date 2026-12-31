import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DiningError } from "./menu";
export const booking = z
  .object({
    action: z.literal("book"),
    requestKey: z.string().uuid(),
    guest: z.string().trim().min(1).max(80),
    table: z.string().trim().min(1).max(24),
    party: z.number().int().min(1).max(100),
    startsAt: z.string().datetime(),
    minutes: z.number().int().min(15).max(240)
  })
  .strict();
export const bookingMove = z
  .object({
    action: z.literal("bookingState"),
    id: z.string().min(1).max(96),
    state: z.enum(["SEATED", "DONE", "CANCELLED"])
  })
  .strict();
export async function reserve(shopId: string, d: z.infer<typeof booking>) {
  const tableKey = d.table.replace(/\s+/g, " ").trim().toLocaleUpperCase("en-PK");
  const startsAt = new Date(d.startsAt);
  const endsAt = new Date(startsAt.getTime() + d.minutes * 60000);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Shop" WHERE "id"=${shopId} FOR UPDATE`;
    const prev = await tx.restaurantReservation.findUnique({
      where: { shopId_requestKey: { shopId, requestKey: d.requestKey } }
    });
    if (prev) {
      if (
        prev.tableKey !== tableKey ||
        prev.startsAt.getTime() !== startsAt.getTime() ||
        prev.endsAt.getTime() !== endsAt.getTime() ||
        prev.party !== d.party ||
        prev.guest !== d.guest
      )
        throw new DiningError("This booking reference is already in use.", 409);
      return prev;
    }
    if (startsAt.getTime() < Date.now() - 60000 || startsAt.getTime() > Date.now() + 366 * 86400000)
      throw new DiningError("Choose a future time within one year.");
    if (
      await tx.restaurantReservation.findFirst({
        where: {
          shopId,
          tableKey,
          state: { in: ["BOOKED", "SEATED"] },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt }
        },
        select: { id: true }
      })
    )
      throw new DiningError("That table is already booked for this time.", 409);
    return tx.restaurantReservation.create({
      data: { shopId, requestKey: d.requestKey, tableKey, guest: d.guest, party: d.party, startsAt, endsAt }
    });
  });
}
export async function moveBooking(shopId: string, d: z.infer<typeof bookingMove>) {
  const allowed = d.state === "DONE" ? ["SEATED"] : ["BOOKED"];
  const r = await prisma.restaurantReservation.updateMany({
    where: { shopId, id: d.id, state: { in: allowed } },
    data: { state: d.state }
  });
  if (!r.count) {
    const prev = await prisma.restaurantReservation.findFirst({ where: { id: d.id, shopId }, select: { state: true } });
    if (prev?.state !== d.state) throw new DiningError("This booking is unavailable or has already changed.", 409);
  }
}
