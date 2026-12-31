import { lockShop } from "@/lib/restaurant/lock";
import { z } from "zod";
import { booking, bookingMove, reserve, moveBooking } from "@/lib/restaurant/reservations";
import { prisma } from "@/lib/prisma";
import { isManagerOrAdmin } from "@/lib/permissions";
import { diner, readBody, failure, addDish, directMode, ticket, progress } from "@/lib/restaurant/service";
import { dishSchema, orderSchema, stateSchema, DiningError } from "@/lib/restaurant/menu";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const user = await diner();
    const where = { shopId: user.shopId };
    const manager = isManagerOrAdmin(user.role);
    const [menu, board, recent, ingredients, customers, profile, bookings] = await Promise.all([
      prisma.restaurantDish.findMany({
        where: manager ? where : { ...where, active: true },
        orderBy: { name: "asc" },
        take: 500
      }),
      prisma.restaurantTicket.findMany({
        where: { ...where, state: { in: ["REQUESTED", "QUEUED", "COOKING", "READY"] } },
        orderBy: { createdAt: "asc" },
        take: 200
      }),
      prisma.restaurantTicket.findMany({
        where: { ...where, state: "CLOSED" },
        orderBy: { updatedAt: "desc" },
        take: 20
      }),
      manager
        ? prisma.product.findMany({
            where: { ...where, status: "ACTIVE", OR: [{ productType: null }, { productType: { not: "MENU_DISH" } }] },
            select: { id: true, name: true, unit: true },
            orderBy: { name: "asc" },
            take: 500
          })
        : [],
      prisma.customer.findMany({
        where: { ...where, status: "ACTIVE" },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
        take: 200
      }),
      manager
        ? prisma.restaurantProfile.findUnique({
            where: { shopId: user.shopId },
            select: { publicCode: true, directOpen: true }
          })
        : null,
      prisma.restaurantReservation.findMany({
        where: { ...where, state: { in: ["BOOKED", "SEATED"] }, endsAt: { gt: new Date(Date.now() - 86400000) } },
        select: { id: true, guest: true, tableKey: true, party: true, startsAt: true, endsAt: true, state: true },
        orderBy: { startsAt: "asc" },
        take: 150
      })
    ]);
    const clean = (t: (typeof board)[number]) => ({
      id: t.id,
      state: t.state,
      kind: t.kind,
      tableLabel: t.tableLabel,
      createdAt: t.createdAt.toISOString(),
      totalPaisa: t.totalPaisa,
      lines: (t.lines as unknown as { name: string; quantity: number; modifier: string | null }[]).map((l) => ({
        name: l.name,
        quantity: l.quantity,
        modifier: l.modifier
      }))
    });
    return Response.json(
      {
        manager,
        menu: menu.map((d) => ({
          id: d.id,
          name: d.name,
          pricePaisa: d.pricePaisa,
          modifiers: d.modifiers,
          active: d.active,
          ...(manager ? { recipe: d.recipe } : {})
        })),
        tickets: board.map(clean),
        recent: recent.map(clean),
        ingredients,
        customers,
        profile,
        bookings
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (e) {
    return failure(e);
  }
}
const command = z.discriminatedUnion("action", [
  dishSchema,
  orderSchema,
  booking,
  bookingMove,
  z.object({ action: z.literal("move"), id: z.string().min(1).max(100), state: stateSchema }).strict(),
  z.object({ action: z.literal("direct"), open: z.boolean() }).strict(),
  z.object({ action: z.literal("availability"), id: z.string().min(1).max(100), active: z.boolean() }).strict()
]);
export async function POST(req: Request) {
  try {
    const user = await diner();
    const data = command.parse(await readBody(req));
    if (["dish", "direct", "availability"].includes(data.action) && !isManagerOrAdmin(user.role))
      throw new DiningError("Manager access required.", 403);
    if (data.action === "book") await reserve(user.shopId, data);
    if (data.action === "bookingState") await moveBooking(user.shopId, data);
    if (data.action === "dish") await addDish(user.shopId, data);
    if (data.action === "direct") await directMode(user.shopId, data.open);
    if (data.action === "availability") {
      const r = await prisma.$transaction(async tx => {
        await lockShop(tx, user.shopId);
        return tx.restaurantDish.updateMany({
        where: { shopId: user.shopId, id: data.id },
        data: { active: data.active }
      });
      });
      if (!r.count) throw new DiningError("Dish not found.", 404);
    }
    if (data.action === "order") {
      const t = await ticket(user.shopId, data);
      return Response.json({ ok: true, id: t.id, state: t.state });
    }
    if (data.action === "move") {
      const t = await progress(user.shopId, user.id, data.id, data.state);
      return Response.json({ ok: true, id: t.id, state: t.state });
    }
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
