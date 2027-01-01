// Optional screen test. Run against the disposable database and local Next app only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.SHOPIQ_PLAYWRIGHT_PATH || "playwright");
const base = new URL(process.env.SHOPIQ_TEST_URL || "http://127.0.0.1:3000");
const target = new URL(process.env.DATABASE_URL || "");
if (
  process.env.SHOPIQ_SEED_LOCAL !== "yes" ||
  base.protocol !== "http:" ||
  !["localhost", "127.0.0.1"].includes(base.hostname) ||
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  !["postgres:", "postgresql:"].includes(target.protocol) ||
  !/^\/shopiq_(test|ci)(_[a-z0-9]+)*$/i.test(target.pathname) ||
  target.searchParams.has("host") ||
  target.searchParams.has("hostaddr") ||
  (target.searchParams.has("schema") && target.searchParams.get("schema") !== "public")
)
  throw Error("Use a disposable ShopIQ test database and localhost only.");
const db = new PrismaClient();
let browser;
try {
  const email = "ui-" + randomUUID() + "@example.invalid",
    pw = randomUUID();
  await db.shop.create({
    data: {
      name: "Sample Karachi Kitchen",
      city: "Karachi",
      businessType: "RESTAURANT",
      users: { create: { role: "ADMIN", email, name: "QA owner", passwordHash: await bcrypt.hash(pw, 5) } }
    }
  });
  browser = await chromium.launch({
    headless: true,
    ...(process.env.SHOPIQ_CHROME ? { executablePath: process.env.SHOPIQ_CHROME } : {}),
    args: ["--disable-gpu", "--disable-dev-shm-usage"]
  });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }),
    page = await context.newPage();
  page.setDefaultNavigationTimeout(150000);
  page.setDefaultTimeout(60000);
  const auth = await context.request.post(base.origin + "/api/auth/login", { data: { email, password: pw } });
  assert.equal(auth.status(), 200, "app must use the same disposable DB");
  await page.goto(base.origin + "/admin/restaurant?view=menu", { waitUntil: "domcontentloaded" });
  const main = page.locator('.rk[aria-label="Restaurant counter workspace"]');
  await main.getByRole("button",{name:"Add a dish",exact:true}).click();
  const dishDialog=page.getByRole("dialog",{name:"Add a dish"});
  await dishDialog.getByLabel("Dish name").fill("Karachi chai");
  await dishDialog.getByLabel("Price · Rs").fill("120");
  await dishDialog.getByRole("button", { name: "Save dish" }).click();
  await dishDialog.waitFor({state:"hidden"});
  await main.getByText("Dish added.", { exact: true }).waitFor();
  await main.getByRole("link", { name: "New order", exact: true }).click();
  await main.getByRole("button", { name: "Add Karachi chai", exact: true }).click();
  await page.getByRole("button", { name: "Send to kitchen", exact: true }).click();
  await main.getByText("Sent to the kitchen.", { exact: true }).waitFor();
  await main.getByRole("link", { name: "Kitchen", exact: true }).click();
  const ticket = main.locator(".rk-ticket").filter({ hasText: "Karachi chai" });
  await ticket.getByRole("button", { name: "Start cooking" }).click();
  await ticket.getByRole("button", { name: "Mark ready" }).click();
  const cash = ticket.getByRole("button", { name: "Cash received" });
  await cash.click();
  const confirm = page.getByRole("dialog");
  await confirm.getByRole("button",{name:"Go back"}).waitFor();
  await page.keyboard.press("Escape");
  await confirm.waitFor({state:"hidden"});
  assert.equal(await cash.evaluate(node=>node===document.activeElement),true,"restore the exact ticket button");
  await ticket.getByText("Ready",{exact:true}).waitFor();
  await cash.click();
  await confirm.getByRole("button",{name:"Record cash payment"}).click();
  await main.locator("summary").filter({hasText:"Recently settled (1)"}).waitFor();
  await main.locator("summary").filter({ hasText: "Recently settled" }).click();
  await ticket.getByRole("link", { name: /Print receipt/ }).waitFor();
  const receipt = await ticket.getByRole("link", { name: /Print receipt/ }).getAttribute("href");
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2),
    "counter must fit 390px"
  );
  const p = await context.newPage(); p.setDefaultTimeout(60000);
  await p.goto(new URL(receipt, base).href, { waitUntil: "domcontentloaded", timeout: 150000 });
  await p.getByText("Karachi chai", { exact: true }).first().waitFor();
  await p.close();
  await main.getByRole("link",{name:"Menu",exact:true}).click();
  await main.locator("summary").filter({hasText:"pickup QR"}).click();
  await main.getByRole("button",{name:"Open pickup link",exact:true}).click();
  await main.getByLabel("Table for QR code").fill("A3");
  await page.waitForFunction(()=>document.querySelector('input[aria-label="Share this menu link"]')?.value.endsWith("?table=A3"));
  const tableUrl=await main.getByLabel("Share this menu link").inputValue();
  const publicContext=await browser.newContext({viewport:{width:390,height:844}});
  const guest=await publicContext.newPage();guest.setDefaultTimeout(60000);
  await guest.goto(tableUrl,{waitUntil:"domcontentloaded",timeout:150000});
  await guest.getByText("TABLE A3",{exact:true}).waitFor();
  await guest.getByRole("button",{name:"Add Karachi chai",exact:true}).click();
  await guest.getByRole("button",{name:"Request table order",exact:true}).click();
  await guest.getByText("Ask staff to confirm your table request.").waitFor();
  await publicContext.close();
  await main.getByRole("link",{name:"Kitchen",exact:true}).click();
  const tableTicket=main.locator(".rk-ticket").filter({hasText:"Table A3"});
  await tableTicket.getByText("Online request",{exact:true}).waitFor();
  await tableTicket.getByRole("button",{name:"Accept order"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Accept order"}).click();
  await tableTicket.getByText("Waiting",{exact:true}).waitFor();
  await page.getByRole("button",{name:/(?:Display|Navigation) language: English/i}).click();
  await main.getByText("Restaurant ka counter",{exact:true}).waitFor();

  console.log(
    "PASS 390px Chromium: menu creation, order, three kitchen/checkout actions and printable receipt without horizontal overflow"
  );
} finally {
  await browser?.close();
  await db.$disconnect();
}
