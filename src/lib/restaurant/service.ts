import { randomUUID, createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isManagerOrAdmin } from "@/lib/permissions";
import {
  decrementStockForSale,
  lockActiveProductsForSale,
  InsufficientStockError,
  SaleProductNotFoundError
} from "@/lib/invoice-stock";
import { syncAutomaticInvoicePayment } from "@/lib/payment-workflow";
import { z } from "zod";
import {
  DiningError,
  dishSchema,
  modifiersSchema,
  recipeSchema,
  quote,
  orderSchema,
  publicOrderSchema,
  assertDistinct,
  ingredients,
  canMove,
  stateSchema,
  type State,
  type Line
} from "./menu";

export async function diner(owner = false) {
  const u = await getCurrentUser();
  if (!u) throw new DiningError("Please sign in.", 401);
  if (u.shop.businessType !== "RESTAURANT" || (owner && !isManagerOrAdmin(u.role)))
    throw new DiningError("Unavailable for this workspace or role.", 403);
  return u;
}
export async function readBody(req: Request) {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    throw new DiningError("JSON required.", 415);
  if (req.headers.get("sec-fetch-site") === "cross-site")
    throw new DiningError("Cross-site requests are not supported.", 403);
  const reader = req.body?.getReader();
  if (!reader) throw new DiningError("Missing order.");
  let bytes = 0;
  const decoder = new TextDecoder();
  let value = "";
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    bytes += r.value.byteLength;
    if (bytes > 32768) {
      await reader.cancel();
      throw new DiningError("Request too large.", 413);
    }
    value += decoder.decode(r.value, { stream: true });
  }
  try {
    return JSON.parse(value + decoder.decode());
  } catch {
    throw new DiningError("Invalid JSON.");
  }
}
export function failure(err: unknown) {
  const e =
    err instanceof DiningError
      ? err
      : err instanceof z.ZodError
        ? new DiningError("Check the details and try again.")
        : err instanceof InsufficientStockError || err instanceof SaleProductNotFoundError
          ? new DiningError(err.message, 409)
          : null;
  if (!e)
    console.error(
      "Restaurant request failed",
      err instanceof Prisma.PrismaClientKnownRequestError ? err.code : "unexpected"
    );
  return Response.json(
    { error: e?.message ?? "Could not save. Please try again." },
    { status: e?.status ?? 500, headers: { "cache-control": "no-store" } }
  );
}
export async function addDish(shopId: string, input: z.infer<typeof dishSchema>) {
  assertDistinct(input.recipe, (x) => x.productId);
  assertDistinct(input.modifiers, (x) => x.name.toLowerCase());
  return prisma.$transaction(async (tx) => {
    const available = await tx.product.count({
      where: {
        shopId,
        status: "ACTIVE",
        id: { in: input.recipe.map((r) => r.productId) },
        OR: [{ productType: null }, { productType: { not: "MENU_DISH" } }]
      }
    });
    if (available !== input.recipe.length) throw new DiningError("One of the ingredients is unavailable.", 409);
    if (input.id) {
      const old = await tx.restaurantDish.findFirst({ where: { id: input.id, shopId } });
      if (!old) throw new DiningError("Dish not found.", 404);
      await tx.product.updateMany({
        where: { id: old.productId, shopId },
        data: { name: input.name, salePrice: input.pricePaisa / 100 }
      });
      return tx.restaurantDish.update({
        where: { id: old.id },
        data: { name: input.name, pricePaisa: input.pricePaisa, recipe: input.recipe, modifiers: input.modifiers }
      });
    }
    const product = await tx.product.create({
      data: {
        shopId,
        name: input.name,
        sku: "DISH-" + randomUUID(),
        unit: "plate",
        productType: "MENU_DISH",
        salePrice: input.pricePaisa / 100,
        reorderLevel: 0,
        reorderQuantity: 0
      }
    });
    return tx.restaurantDish.create({
      data: {
        shopId,
        name: input.name,
        productId: product.id,
        pricePaisa: input.pricePaisa,
        recipe: input.recipe,
        modifiers: input.modifiers
      }
    });
  });
}
type Tx = Prisma.TransactionClient;
async function lockShop(tx: Tx, shopId: string) {
  const match = await tx.$queryRaw<
    { id: string }[]
  >`SELECT "id" FROM "Shop" WHERE "id"=${shopId} AND "businessType"::text='RESTAURANT' FOR UPDATE`;
  if (!match.length) throw new DiningError("Restaurant unavailable.", 404);
}
export async function directMode(shopId: string, open: boolean) {
  return prisma.$transaction(async (tx) => {
    await lockShop(tx, shopId);
    return tx.restaurantProfile.upsert({
      where: { shopId },
      create: { shopId, publicCode: randomUUID(), directOpen: open },
      update: open ? { directOpen: true } : { directOpen: false, publicCode: randomUUID() }
    });
  });
}
type Order = z.infer<typeof orderSchema> | z.infer<typeof publicOrderSchema>;
export async function ticket(shopId: string, data: Order, publicCode?: string) {
  return prisma.$transaction(async (tx) => {
    await lockShop(tx, shopId);
    const counter = "kind" in data ? data : null;
    const kind = counter?.kind ?? "DIRECT";
    const label = kind === "DINE_IN" ? counter?.tableLabel : publicCode ? data.tableLabel : null;
    if (kind === "DINE_IN" && !label) throw new DiningError("Choose a table.");
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([kind, label ?? null, counter?.customerId ?? null, data.cart]))
      .digest("hex");
    const requestKey = (publicCode ? "direct:" : "till:") + data.requestKey;
    if (publicCode && !(await tx.restaurantProfile.findFirst({ where: { shopId, publicCode, directOpen: true } })))
      throw new DiningError("Ordering is closed.", 404);
    const prev = await tx.restaurantTicket.findUnique({ where: { shopId_requestKey: { shopId, requestKey } } });
    if (prev) {
      if (prev.fingerprint !== fingerprint) throw new DiningError("This order key was already used.", 409);
      return prev;
    }
    if (publicCode) {
      if (data.cart.reduce((s, r) => s + r.quantity, 0) > 30)
        throw new DiningError("Maximum 30 portions per pickup request.");
      const now = Date.now();
      await tx.restaurantTicket.updateMany({
        where: { shopId, kind: "DIRECT", state: "REQUESTED", createdAt: { lt: new Date(now - 3600000) } },
        data: { state: "DECLINED" }
      });
      const [minute, backlog] = await Promise.all([
        tx.restaurantTicket.count({ where: { shopId, kind: "DIRECT", createdAt: { gte: new Date(now - 60000) } } }),
        tx.restaurantTicket.count({
          where: { shopId, state: "REQUESTED", createdAt: { gte: new Date(now - 3600000) } }
        })
      ]);
      if (minute >= 12 || backlog >= 40) throw new DiningError("Online orders are busy. Please try again later.", 429);
    }
    if (
      counter?.customerId &&
      !(await tx.customer.findFirst({
        where: { id: counter.customerId, shopId, status: "ACTIVE" },
        select: { id: true }
      }))
    )
      throw new DiningError("Customer not found.");
    const dishes = await tx.restaurantDish.findMany({
      where: { shopId, active: true, id: { in: data.cart.map((x) => x.dishId) } }
    });
    const { lines, totalPaisa } = quote(
      dishes.map((d) => ({
        ...d,
        recipe: recipeSchema.parse(d.recipe),
        modifiers: modifiersSchema.parse(d.modifiers)
      })),
      data.cart
    );
    if ("expectedPaisa" in data && totalPaisa !== data.expectedPaisa)
      throw new DiningError("Menu price changed. Refresh the menu and review your order.", 409);
    return tx.restaurantTicket.create({
      data: {
        shopId,
        requestKey,
        fingerprint,
        kind,
        tableLabel: label ?? null,
        customerId: counter?.customerId,
        state: publicCode ? "REQUESTED" : "QUEUED",
        lines,
        totalPaisa
      }
    });
  });
}
export async function progress(shopId: string, userId: string, ticketId: string, to: State) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "RestaurantTicket" WHERE "id"=${ticketId} AND "shopId"=${shopId} FOR UPDATE`;
    const t = await tx.restaurantTicket.findFirst({ where: { id: ticketId, shopId } });
    if (!t) throw new DiningError("Ticket not found.", 404);
    const from = stateSchema.parse(t.state);
    if (from === to) return t;
    if (!canMove(from, to)) throw new DiningError("This ticket has changed. Refresh and check its current step.", 409);
    if (from === "REQUESTED" && to === "QUEUED" && t.createdAt.getTime() < Date.now() - 3600000)
      throw new DiningError("This pickup request expired. Decline it and ask for a new order.", 409);
    const lines = t.lines as unknown as Line[];
    let invoiceId = t.invoiceId;
    if (to === "COOKING") {
      const demand = ingredients(lines);
      if (demand.length) {
        const locked = await lockActiveProductsForSale(tx, shopId, demand);
        for (const l of lines)
          l.costPaisa = l.recipe.reduce(
            (v, r) => v + Math.round(Number(locked.get(r.productId)!.costPrice) * 100) * r.units,
            0
          );
        await decrementStockForSale(tx, {
          shopId,
          userId,
          invoiceNo: "KIT-" + t.id,
          lines: demand,
          products: locked,
          notes: "Ingredients used in kitchen"
        });
      }
    }
    if (to === "CLOSED") {
      const amount = t.totalPaisa / 100;
      const inv = await tx.invoice.create({
        data: {
          shopId,
          createdById: userId,
          customerId: t.customerId,
          invoiceNo: "REST-" + t.id,
          total: amount,
          subtotal: amount,
          paidAmount: amount,
          dueAmount: 0,
          status: "PAID",
          channel: "RESTAURANT",
          paymentBreakdown: { CASH: amount },
          cashierCounter: t.tableLabel,
          items: {
            create: lines.map((l) => ({
              productId: l.productId,
              quantity: l.quantity,
              costPrice: l.costPaisa / 100,
              unitPrice: l.pricePaisa / 100,
              total: (l.quantity * l.pricePaisa) / 100
            }))
          }
        },
        include: { items: { include: { product: { select: { name: true } } } }, customer: { select: { name: true } } }
      });
      await syncAutomaticInvoicePayment(tx, { shopId, invoice: inv, amount, method: "CASH", createdById: userId });
      if (t.customerId)
        await tx.customer.updateMany({
          where: { id: t.customerId, shopId, status: "ACTIVE" },
          data: { lastVisitAt: new Date() }
        });
      invoiceId = inv.id;
    }
    return tx.restaurantTicket.update({
      where: { id: t.id },
      data: { state: to, invoiceId, ...(to === "COOKING" ? { lines } : {}) }
    });
  });
}
