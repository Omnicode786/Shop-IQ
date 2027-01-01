import type { Prisma } from "@prisma/client";
import { DiningError } from "./menu";

/** Keep restaurant transactions serialized with workspace writes and recheck the tenant type. */
export async function lockShop(tx: Prisma.TransactionClient, shopId: string) {
  const match = await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "Shop" WHERE "id"=${shopId} AND "businessType"::text='RESTAURANT' FOR UPDATE`;
  if (!match.length) throw new DiningError("Restaurant unavailable.", 404);
}
