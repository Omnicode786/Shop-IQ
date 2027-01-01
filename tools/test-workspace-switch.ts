/** First-time owner selection is atomic; a selected tenant cannot switch models. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient, type UserRole, type WorkspaceBusinessType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { reserve } from "../src/lib/restaurant/reservations";
import { assertLocalDemoTarget } from "../prisma/seed-guard";

const url = new URL(process.env.SHOPIQ_TEST_URL || "http://127.0.0.1:4326");
assert.equal(url.hostname, "127.0.0.1");
assertLocalDemoTarget();
const db = new PrismaClient();

async function run() {
  const pass = randomUUID();
  const hash = await bcrypt.hash(pass, 4);
  const eventType = "WORKSPACE_MODEL_CHANGED";
  async function fixture(businessType?: WorkspaceBusinessType) {
    const roles: UserRole[] = ["ADMIN", "STAFF", "MANAGER"];
    return db.shop.create({
      data: {
        name: "QA One-time Setup " + randomUUID(),
        city: "Karachi",
        businessType,
        users: {
          create: roles.map(role => ({
            role, email: randomUUID() + "@example.invalid", name: "QA " + role, passwordHash: hash,
          })),
        },
      },
      include: { users: true },
    });
  }

  type Fixture = Awaited<ReturnType<typeof fixture>>;
  async function login(shop: Fixture, role: UserRole = "ADMIN") {
    const u = shop.users.find(x => x.role === role)!;
    const r = await fetch(new URL("/api/auth/login", url), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: u.email, password: pass }),
    });
    assert.equal(r.status, 200);
    const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
    assert.ok(cookie);
    return cookie;
  }

  function patch(cookie: string, body: unknown) {
    return fetch(new URL("/api/workspace", url), {
      method: "PATCH", headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }
  async function current(cookie: string) {
    const r = await fetch(new URL("/api/workspace", url), { headers: { cookie } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control") || "", /no-store/);
    return (await r.json()).workspace;
  }
  async function assertSetupRedirect(cookie: string, target: string) {
    const r = await fetch(new URL("/admin/setup", url), { redirect: "manual", headers: { cookie } });
    if ([303, 307, 308].includes(r.status)) {
      assert.ok(r.headers.get("location")?.endsWith(target));
    } else {
      // Next may flush the enclosing shell before rendering the server-side
      // redirect. The streamed redirect instruction and absence of the form
      // are equivalent to the 3xx for the browser.
      assert.equal(r.status, 200);
      const body = await r.text();
      assert.ok(body.includes("NEXT_REDIRECT;replace;" + target + ";307;") || body.includes("url=" + target),
        "Expected streamed redirect to " + target);
      assert.ok(!body.includes('name="businessType"'), "Locked setup must not render a chooser");
    }
  }
  const countEvents = (shopId: string) => db.activityLog.count({ where: { shopId, type: eventType } });
  const choose = (cookie: string, businessType: WorkspaceBusinessType) => patch(cookie, { businessType });

  // Existing legacy/unset tenant: only a live administrator may choose.
  const empty = await fixture();
  const owner = await login(empty);
  const manager = await login(empty, "MANAGER");
  const staff = await login(empty, "STAFF");
  assert.equal((await current(owner)).businessType, null);
  assert.equal((await current(owner)).canConfigure, true);
  assert.equal((await current(staff)).canConfigure, false);
  assert.equal((await current(manager)).canConfigure, false);
  assert.equal((await choose("", "WAREHOUSE")).status, 401);
  assert.equal((await choose(staff, "WAREHOUSE")).status, 403);
  assert.equal((await choose(manager, "WAREHOUSE")).status, 403);
  assert.equal((await patch(owner, { businessType: null })).status, 400);
  assert.equal((await patch(owner, { businessType: "UNKNOWN" })).status, 400);
  const other = await fixture("RESTAURANT");
  assert.equal((await patch(owner, { businessType: "WAREHOUSE", shopId: other.id })).status, 400);
  assert.equal((await current(owner)).businessType, null);
  assert.equal(await countEvents(empty.id), 0);
  const setup = await fetch(new URL("/admin/setup", url), { redirect: "manual", headers: { cookie: owner } });
  assert.equal(setup.status, 200);
  await assertSetupRedirect(manager, "/admin/dashboard");

  // Concurrent devices choosing different types: only one writer succeeds.
  const twoOwners = await Promise.all([login(empty), login(empty)]);
  const competing = await Promise.all([
    choose(twoOwners[0], "WAREHOUSE"),
    choose(twoOwners[1], "RESTAURANT"),
  ]);
  assert.deepEqual(competing.map(r => r.status).sort(), [200, 409]);
  const winner = (await competing.find(r => r.status === 200)!.json()).workspace;
  assert.equal(winner.canConfigure, false);
  const locked = await current(owner);
  assert.equal(locked.businessType, winner.businessType);
  assert.equal(locked.canConfigure, false);
  assert.equal((await current(staff)).businessType, winner.businessType);
  assert.equal((await current(manager)).businessType, winner.businessType);
  assert.equal(await countEvents(empty.id), 1);
  assert.equal((await choose(owner, winner.businessType)).status, 200);
  assert.equal((await choose(owner, "KIRYANA")).status, 409);
  assert.equal((await choose(staff, winner.businessType)).status, 403);
  assert.equal(await countEvents(empty.id), 1);
  await assertSetupRedirect(owner, "/admin/dashboard");

  // Two identical first requests are safe even while the first has not yet completed.
  const same = await fixture();
  const sameCookies = await Promise.all([login(same), login(same)]);
  const duplicates = await Promise.all(sameCookies.map(cookie => choose(cookie, "KIRYANA")));
  assert.deepEqual(duplicates.map(r => r.status), [200, 200]);
  for (const r of duplicates) {
    assert.equal((await r.json()).workspace.canConfigure, false);
  }
  assert.equal((await current(sameCookies[0])).businessType, "KIRYANA");
  assert.equal(await countEvents(same.id), 1);

  // A revoked/demoted session cannot configure even an unset workspace.
  const inactive = await fixture();
  const inactiveCookie = await login(inactive);
  const inactiveOwner = inactive.users.find(x => x.role === "ADMIN")!;
  await db.user.update({ where: { id: inactiveOwner.id }, data: { status: "SUSPENDED" } });
  assert.equal((await choose(inactiveCookie, "RETAIL")).status, 401);
  assert.equal((await db.shop.findUniqueOrThrow({ where: { id: inactive.id } })).businessType, null);
  assert.equal(await countEvents(inactive.id), 0);

  // Pre-existing warehouse: a blocked change must preserve allocated stock,
  // and removing the allocation does not unlock the model.
  const warehouse = await fixture("WAREHOUSE");
  const warehouseOwner = await login(warehouse);
  const p = await db.product.create({ data: { shopId: warehouse.id, sku: "BIN", name: "Carton", salePrice: 120, stockQty: 3 } });
  const bin = await db.warehouseLocation.create({ data: { shopId: warehouse.id, name: "A", nameKey: "a" } });
  const key = { shopId_productId_locationId: { shopId: warehouse.id, productId: p.id, locationId: bin.id } };
  await db.warehouseBalance.create({ data: { ...key.shopId_productId_locationId, quantity: 3 } });
  assert.equal((await current(warehouseOwner)).canConfigure, false);
  assert.equal((await choose(warehouseOwner, "RETAIL")).status, 409);
  assert.equal((await db.warehouseBalance.findUniqueOrThrow({ where: key })).quantity, 3);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty, 3);
  await db.warehouseBalance.update({ where: key, data: { quantity: 0 } });
  assert.equal((await choose(warehouseOwner, "RESTAURANT")).status, 409);
  assert.equal((await db.product.findUniqueOrThrow({ where: { id: p.id } })).stockQty, 3);
  await assert.rejects(reserve(warehouse.id, {
    action: "book", guest: "QA", table: "T2", party: 2, minutes: 60,
    startsAt: new Date(Date.now() + 86400000).toISOString(), requestKey: randomUUID(),
  }), /Restaurant unavailable/);
  assert.equal(await db.restaurantReservation.count({ where: { shopId: warehouse.id } }), 0);
  assert.equal((await current(warehouseOwner)).businessType, "WAREHOUSE");
  assert.equal(await countEvents(warehouse.id), 0);

  // Pre-existing restaurant: neither open bookings nor a completed day can
  // permit a switch. Public QR intake and all original records stay untouched.
  const restaurantOwner = await login(other);
  await db.restaurantProfile.create({ data: { shopId: other.id, publicCode: randomUUID(), directOpen: true } });
  const reservation = await db.restaurantReservation.create({
    data: { shopId: other.id, requestKey: randomUUID(), guest: "QA", tableKey: "T1", party: 2, startsAt: new Date(), endsAt: new Date(Date.now() + 3600000) },
  });
  assert.equal((await choose(restaurantOwner, "RETAIL")).status, 409);
  assert.equal((await db.restaurantReservation.findUniqueOrThrow({ where: { id: reservation.id } })).state, "BOOKED");
  await db.restaurantReservation.update({ where: { id: reservation.id }, data: { state: "CANCELLED" } });
  for (const type of ["RETAIL", "KIRYANA", "WAREHOUSE", "WHOLESALE", "APPAREL", "ELECTRONICS"] as const) {
    assert.equal((await choose(restaurantOwner, type)).status, 409);
  }
  assert.equal((await choose(restaurantOwner, "RESTAURANT")).status, 200);
  assert.equal((await current(restaurantOwner)).businessType, "RESTAURANT");
  assert.equal((await db.restaurantProfile.findUniqueOrThrow({ where: { shopId: other.id } })).directOpen, true);
  assert.equal(await countEvents(other.id), 0);

  // A settings request must not accept type changes or cross-tenant targeting.
  const settings = { name: "QA Renamed", city: "Karachi", currency: "PKR", businessType: "WAREHOUSE" };
  async function settingsPatch(shopId: string) {
    return fetch(new URL("/api/shops/" + shopId, url), {
      method: "PATCH", headers: { cookie: restaurantOwner, "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
  }
  assert.equal((await settingsPatch(warehouse.id)).status, 404);
  assert.equal((await settingsPatch(other.id)).status, 200);
  assert.equal((await current(restaurantOwner)).businessType, "RESTAURANT");
  assert.equal((await db.shop.findUniqueOrThrow({ where: { id: warehouse.id } })).businessType, "WAREHOUSE");

  console.log("PASS one-time business setup, concurrent competing and identical selections, idempotent retry, role and tenant restrictions, revoked session, direct setup redirect, immutable existing restaurant and warehouse, intact bookings/QR/stock, stale restaurant operation denied, settings bypass rejected");
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
