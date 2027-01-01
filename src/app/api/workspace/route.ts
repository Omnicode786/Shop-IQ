import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BUSINESS_TYPES } from "@/lib/business-types";
import { apiError, unauthorized, forbidden, conflict } from "@/lib/api-response";

export const dynamic = "force-dynamic";
const options = z.object({ businessType: z.enum(BUSINESS_TYPES) }).strict();
const headers = { "Cache-Control": "private, no-store" };

type Actor = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;
function workspace(user: Actor, shop = user.shop) {
  return {
    shopId: shop.id,
    name: shop.name,
    currency: shop.currency,
    businessType: shop.businessType,
    canConfigure: user.role === "ADMIN" && shop.businessType === null,
  };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    return NextResponse.json({ workspace: workspace(user) }, { headers });
  } catch (error) {
    return apiError(error, "Unable to load this workspace.");
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    if (user.role !== "ADMIN") return forbidden();
    const { businessType } = options.parse(await request.json());

    const shop = await prisma.$transaction(async tx => {
      // A session can become stale between authentication and mutation. Hold the
      // active admin's row while committing setup, and never trust a body shop ID.
      const actor = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User"
        WHERE id = ${user.id} AND "shopId" = ${user.shopId}
          AND status = 'ACTIVE' AND role = 'ADMIN'
        FOR SHARE
      `;
      if (actor.length !== 1) return null;

      // Only the unconfigured state can transition. PostgreSQL rechecks this
      // predicate after waiting on a conflicting writer, so concurrent devices
      // cannot overwrite each other's selection.
      const selected = await tx.shop.updateMany({
        where: { id: user.shopId, businessType: null },
        data: { businessType },
      });

      if (selected.count === 1) {
        await tx.activityLog.create({
          data: {
            shopId: user.shopId,
            userId: user.id,
            type: "WORKSPACE_MODEL_CHANGED",
            title: "Workspace model set to " + businessType,
          },
        });
      }

      // Read the actual persisted value (including a concurrent winner). A
      // retry of the same selection is harmless and creates no second event.
      return tx.shop.findUniqueOrThrow({ where: { id: user.shopId } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });

    if (!shop) return forbidden();
    if (shop.businessType !== businessType) {
      return conflict("Business type has already been set and cannot be changed.");
    }
    return NextResponse.json({ workspace: workspace(user, shop) }, { headers });
  } catch (error) {
    return apiError(error, "Unable to save your business type.");
  }
}
