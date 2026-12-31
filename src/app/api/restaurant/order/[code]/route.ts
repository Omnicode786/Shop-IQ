import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { failure, readBody, ticket } from "@/lib/restaurant/service";
import { DiningError, publicOrderSchema } from "@/lib/restaurant/menu";
export const dynamic = "force-dynamic";
async function open(code: string) {
  if (!z.string().uuid().safeParse(code).success) throw new DiningError("Ordering is closed.", 404);
  const p = await prisma.restaurantProfile.findUnique({
    where: { publicCode: code },
    select: { shopId: true, directOpen: true }
  });
  if (!p?.directOpen) throw new DiningError("Ordering is closed.", 404);
  const shop = await prisma.shop.findFirst({
    where: { id: p.shopId, businessType: "RESTAURANT" },
    select: { id: true, name: true }
  });
  if (!shop) throw new DiningError("Ordering is closed.", 404);
  return shop;
}
export async function GET(_: Request, { params: pendingParams }: { params: Promise<{ code: string }> }) {
  const params = await pendingParams;
  try {
    const shop = await open(params.code);
    const menu = await prisma.restaurantDish.findMany({
      where: { shopId: shop.id, active: true },
      select: { id: true, name: true, pricePaisa: true, modifiers: true },
      orderBy: { name: "asc" },
      take: 500
    });
    return Response.json(
      { name: shop.name, menu },
      { headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } }
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request, { params: pendingParams }: { params: Promise<{ code: string }> }) {
  const params = await pendingParams;
  try {
    const shop = await open(params.code);
    const data = publicOrderSchema.parse(await readBody(req));
    const t = await ticket(shop.id, data, params.code);
    return Response.json(
      { reference: t.id.slice(-7).toUpperCase(), state: t.state, totalPaisa: t.totalPaisa },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (e) {
    return failure(e);
  }
}
