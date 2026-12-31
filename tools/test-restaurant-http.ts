/* Run with a disposable local Postgres DB + Next server configured for that SAME DB.
 * A private random owner is inserted into the verified loopback test DB before login.
 * No HTTP writes can happen against another DB. No real shop, cash, customer or payment provider is used. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { assertLocalDemoTarget } from "../prisma/seed-guard";
const url = new URL(process.env.SHOPIQ_TEST_URL || "http://127.0.0.1:3000");
if (
  url.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
  url.username ||
  url.password ||
  url.pathname !== "/" ||
  url.search
)
  throw Error("Explicit loopback Next test server required.");
assertLocalDemoTarget();
const db = new PrismaClient();
async function http(path: string, method = "GET", body?: unknown, cookie?: string) {
  const res = await fetch(new URL(path, url), {
    method,
    redirect: "manual",
    headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { res, data };
}
async function go() {
  const tag = randomUUID();
  const psw = randomUUID() + randomUUID();
  const email = "restaurant-" + tag + "@example.invalid";
  if (!(await db.$queryRaw<{ db: string }[]>`select current_database() as db`)[0]?.db.startsWith("shopiq_"))
    throw Error("Unexpected database.");
  const shop = await db.shop.create({
    data: {
      name: "Fictional café " + tag,
      city: "Karachi",
      businessType: "RESTAURANT",
      users: { create: { name: "QA operator", email, passwordHash: await bcrypt.hash(psw, 5), role: "ADMIN" } }
    }
  });
  const auth = await http("/api/auth/login", "POST", { email, password: psw });
  assert.equal(auth.res.status, 200, "server must use same disposable DB");
  const cookie = auth.res.headers.get("set-cookie")!.split(";")[0];
  const staffEmail = "staff-" + tag + "@example.invalid";
  const peerEmail = "peer-" + tag + "@example.invalid";
  const hash = await bcrypt.hash(psw, 5);
  await db.user.create({
    data: { shopId: shop.id, role: "STAFF", name: "QA cashier", email: staffEmail, passwordHash: hash }
  });
  await db.shop.create({
    data: {
      name: "Other fictional cafe",
      city: "Karachi",
      businessType: "RESTAURANT",
      users: { create: { role: "ADMIN", name: "Another owner", email: peerEmail, passwordHash: hash } }
    }
  });
  async function signIn(address: string) {
    const r = await http("/api/auth/login", "POST", { email: address, password: psw });
    assert.equal(r.res.status, 200);
    return r.res.headers.get("set-cookie")!.split(";")[0];
  }
  const staff = await signIn(staffEmail),
    peer = await signIn(peerEmail);
  assert.equal((await http("/api/restaurant", "POST", { action: "direct", open: true }, staff)).res.status, 403);
  const action = async (body: any) => http("/api/restaurant", "POST", body, cookie);
  const get = async () => (await http("/api/restaurant", "GET", undefined, cookie)).data;
  const stock = await db.product.create({
    data: { shopId: shop.id, sku: "MILK-QA", name: "Milk", salePrice: 0.3, costPrice: 0.2, stockQty: 500, unit: "ml" }
  });
  const customer = await db.customer.create({ data: { shopId: shop.id, name: "QA diner" } });
  assert.equal((await http("/api/restaurant")).res.status, 401);
  const html = await http("/admin/restaurant?view=kitchen", "GET", undefined, cookie);
  assert.equal(html.res.status, 200);
  assert.equal(
    (
      await action({
        action: "dish",
        name: "Doodh chai",
        pricePaisa: 15950,
        modifiers: [{ name: "Large", extraPaisa: 500 }],
        recipe: [{ productId: stock.id, units: 100 }]
      })
    ).res.status,
    200
  );
  const dish = (await get()).menu[0];
  const order = {
    action: "order",
    requestKey: randomUUID(),
    kind: "DINE_IN",
    tableLabel: "4",
    customerId: customer.id,
    cart: [{ dishId: dish.id, quantity: 2, modifier: "Large" }]
  };
  const [oa, ob] = await Promise.all([action(order), action(order)]);
  assert.equal(oa.res.status, 200);
  assert.equal(ob.res.status, 200);
  assert.equal(oa.data.id, ob.data.id);
  const id = oa.data.id;
  assert.equal((await http("/api/restaurant", "POST", { action: "move", id, state: "COOKING" }, peer)).res.status, 404);
  const kitchen = await http("/print/kitchen/" + id, "GET", undefined, staff);
  assert.equal(kitchen.res.status, 200);
  const otherSlip = await http("/print/kitchen/" + id, "GET", undefined, peer);
  assert(!String(otherSlip.data).includes("Doodh chai"));
  const move = (state: string) => action({ action: "move", id, state });
  assert.equal((await move("CLOSED")).res.status, 409);
  assert.equal((await action({ ...order, tableLabel: "5" })).res.status, 409);
  assert.equal((await move("COOKING")).res.status, 200);
  assert.equal((await move("COOKING")).res.status, 200);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: stock.id } })).stockQty, 300);
  assert.equal((await move("READY")).res.status, 200);
  const closes = await Promise.all([move("CLOSED"), move("CLOSED")]);
  assert(closes.every((x) => x.res.status === 200));
  const inv = await db.invoice.findFirstOrThrow({
    where: { shopId: shop.id },
    include: { payments: true, items: true }
  });
  assert.equal(inv.customerId, customer.id);
  assert.equal(Number(inv.total), 329);
  assert.equal(inv.payments.length, 1);
  assert.equal(Number(inv.payments[0].amount), 329);
  assert.equal(Number(inv.items[0].costPrice), 20);
  assert.equal(await db.stockMovement.count({ where: { shopId: shop.id, reference: "KIT-" + id } }), 1);
  assert.equal((await http("/api/invoices/" + inv.id, "DELETE", undefined, cookie)).res.status, 400);
  assert.equal((await action({ action: "direct", open: true })).res.status, 200);
  const publicCode = (await get()).profile.publicCode;
  const pub = "/api/restaurant/order/" + publicCode;
  const menu = await http(pub);
  assert.equal(menu.res.status, 200);
  assert(!("recipe" in menu.data.menu[0]));
  assert.equal((await http("/order/" + publicCode)).res.status, 200);
  const key = randomUUID();
  const request = { requestKey: key, expectedPaisa: 63800, cart: [{ dishId: dish.id, quantity: 4 }] };
  const oa2 = await http(pub, "POST", request);
  assert.equal(oa2.res.status, 200);
  assert.equal(oa2.data.state, "REQUESTED");
  assert.equal(await db.invoice.count({ where: { shopId: shop.id } }), 1);
  assert.equal((await http(pub, "POST", request)).data.reference, oa2.data.reference);
  assert.equal((await http(pub, "POST", { ...request, requestKey: randomUUID(), expectedPaisa: 1 })).res.status, 409);
  const tableQR = await http(pub, "POST", {
    requestKey: randomUUID(),
    expectedPaisa: 15950,
    tableLabel: "A3",
    cart: [{ dishId: dish.id, quantity: 1 }]
  });
  assert.equal(tableQR.res.status, 200);
  assert.equal(tableQR.data.state, "REQUESTED");
  const tableRequest = await db.restaurantTicket.findFirstOrThrow({
    where: { shopId: shop.id, kind: "DIRECT", tableLabel: "A3" }
  });
  assert.equal(tableRequest.state, "REQUESTED");
  assert.equal((await action({ action: "move", id: tableRequest.id, state: "QUEUED" })).res.status, 200);
  const publicTicket = await db.restaurantTicket.findFirstOrThrow({
    where: { shopId: shop.id, kind: "DIRECT", tableLabel: null }
  });
  assert.equal((await action({ action: "move", id: publicTicket.id, state: "QUEUED" })).res.status, 200);
  assert.equal((await action({ action: "move", id: publicTicket.id, state: "COOKING" })).res.status, 409);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: stock.id } })).stockQty, 300);
  assert.equal((await action({ action: "direct", open: false })).res.status, 200);
  assert.equal((await http(pub)).res.status, 404);
  const b = {
    action: "book",
    requestKey: randomUUID(),
    guest: "Demo guest",
    table: "A 4",
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    minutes: 60,
    party: 2
  };
  const [a, b2] = await Promise.all([action(b), action({ ...b, table: "a  4", requestKey: randomUUID() })]);
  assert.deepEqual([a.res.status, b2.res.status].sort(), [200, 409]);
  assert.equal(await db.restaurantReservation.count({ where: { shopId: shop.id } }), 1);
  console.log(
    "PASS restaurant HTTP: signed-in counter, menu, modifier, receipt/payment, kitchen and stock, pickup, closing links, duplicate clicks and table overlap"
  );
}
go()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
