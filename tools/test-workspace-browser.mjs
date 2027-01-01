/** Run only against a disposable, loopback database-backed app instance. */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base=process.env.SHOPIQ_TEST_BASE_URL;
const fixturePass=process.env.SHOPIQ_DEMO_PASSWORD;
if (!base || new URL(base).hostname !== "127.0.0.1" || process.env.SHOPIQ_SEED_LOCAL?.toLowerCase() !== "yes" || !fixturePass) throw Error("Disposable local QA with demo credentials required");
const shots=process.env.SHOPIQ_TEST_SCREENSHOTS; if(shots)mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({...(process.env.CHROME_EXE?{executablePath:process.env.CHROME_EXE}:{}),headless:true});
const pageErrors=[];
const ctx=await browser.newContext({baseURL:base,viewport:{width:1280,height:840},reducedMotion:"reduce"});
const page=await ctx.newPage();page.setDefaultTimeout(85000);page.setDefaultNavigationTimeout(120000);
page.on("pageerror",e=>pageErrors.push(e.message));
async function shot(name){if(shots)await page.screenshot({path:join(shots,name+".png"),animations:"disabled"});}
async function text(s){await page.getByRole("main").getByText(s,{exact:true}).and(page.locator(":visible")).first().waitFor({state:"visible"});}
async function go(url){const r=await page.goto(url,{waitUntil:"domcontentloaded"});assert.ok(r && r.status()<400,url+" "+r?.status());}
async function width(){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Horizontal overflow at "+page.url());}
try{
 const session="qa-desk-"+Date.now(),email=session+"@demo.invalid";
 await go("/signup"); console.log("Signup rendered");
 await page.getByRole("textbox",{name:"Business name"}).fill("Cedar Test Store");
 await page.getByRole("textbox",{name:"Your name"}).fill("Zara QA");
 await page.getByRole("textbox",{name:"Email"}).fill(email);
 await page.getByLabel(/Password \(at least/).fill(fixturePass);
 const ok=await page.locator("form").evaluate(f=>Array.from(f.elements).filter(e=>e.validity&&!e.validity.valid).map(e=>e.getAttribute("aria-label")));
 assert.deepEqual(ok,[],"All signup fields valid");
 const newAccount=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/auth/signup" && r.request().method()==="POST",{timeout:85000});
 await page.getByRole("button",{name:"Create workspace"}).click({noWaitAfter:true});
 const sign=await newAccount;if(!sign.ok())throw Error("Signup HTTP "+sign.status()+" "+String((await sign.json()).error).slice(0,140));
 await page.waitForURL("**/admin/setup");await text("What kind of business do you run?");
 console.log("Signup saved and setup shown");await shot("01-business-setup");await width();
 assert.equal(await page.getByRole("button",{name:"Open my workspace"}).isDisabled(),true);
 await page.getByText("Restaurant or café",{exact:true}).last().click();await page.getByRole("button",{name:"Open my workspace"}).click();
 await page.getByRole("dialog").getByRole("button",{name:"Continue",exact:true}).click();
 await page.waitForURL("**/admin/dashboard");await text("Take an order");await text("Open kitchen tickets");console.log("Restaurant selected");await shot("02-restaurant-home");
 await page.getByRole("main").getByRole("link",{name:/Kitchen tickets/}).click();await page.waitForURL("**/admin/restaurant?view=kitchen");
 await go("/admin/dashboard");
 await page.setViewportSize({width:375,height:780});await width();await shot("03-mobile-home");
 await page.getByRole("button",{name:"More",exact:true}).click();await page.getByRole("region",{name:"All workspace tools"}).waitFor();console.log("Mobile More opened");
 assert.equal(await page.getByRole("region",{name:"All workspace tools"}).getByRole("link",{name:"Business type"}).count(),0);
 await page.keyboard.press("Escape");
 await go("/admin/setup");await page.waitForURL("**/admin/dashboard");await text("Take an order");
 console.log("Existing restaurant cannot reopen business setup");
 // Retail is deliberately a separate signup, never a switch of this restaurant.
 await page.getByRole("button",{name:"Sign out"}).click();await page.waitForURL("**/login");
 await go("/signup");
 await page.getByRole("textbox",{name:"Business name"}).fill("Cedar Test Kiryana");
 await page.getByRole("textbox",{name:"Your name"}).fill("Zara QA");
 await page.getByRole("textbox",{name:"Email"}).fill(session+"-kiryana@demo.invalid");
 await page.getByLabel(/Password \(at least/).fill(fixturePass);
 const secondSignup=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/auth/signup" && r.request().method()==="POST",{timeout:85000});
 await page.getByRole("button",{name:"Create workspace"}).click({noWaitAfter:true});
 assert.ok((await secondSignup).ok(),"Separate Kiryana signup");
 await page.waitForURL("**/admin/setup");
 await page.locator('input[value="KIRYANA"]:enabled').waitFor({state:"attached"});await page.getByText("Kiryana store",{exact:true}).click();await page.getByRole("button",{name:"Open my workspace"}).click();
 await page.getByRole("dialog").getByRole("button",{name:"Continue",exact:true}).click();
 await page.waitForURL("**/admin/dashboard");await text("Make a sale");await text("Payments");console.log("Separate Kiryana workspace selected");
 await page.getByRole("button",{name:/Display language: English/}).click();await text("Bill banayein");
 await page.reload({waitUntil:"domcontentloaded"});await text("Bill banayein");await width();await shot("04-mobile-kiryana-urdu");
 await page.getByRole("button",{name:/Zaban: Roman Urdu/}).click();
 await page.getByRole("main").getByRole("link",{name:/Stock Find a product/}).click();await page.waitForURL("**/admin/products");
 await page.getByRole("button",{name:"Add product",exact:true}).click();await page.getByRole("dialog").waitFor();
 assert.equal(await page.getByRole("dialog").locator("input[name=barcode]").count(),0);
 await page.getByRole("button",{name:"Barcode, supplier and more"}).click();await page.locator("input[name=barcode]").waitFor();
 await page.getByRole("button",{name:"Hide extra fields"}).click();
 await page.locator("input[name=name]").fill("Tea test");
 await page.locator("input[name=costPrice]").fill("5");await page.locator("input[name=salePrice]").fill("10");await page.locator("input[name=stockQty]").fill("3");
 const productResult=page.waitForResponse(r=>r.request().method()==="POST" && new URL(r.url()).pathname==="/api/products");
 await page.getByRole("dialog").getByRole("button",{name:"Create",exact:true}).click();
 const response=await productResult;assert.ok(response.ok(),"Product creation HTTP "+response.status());
 await page.getByRole("dialog").waitFor({state:"hidden"});await text("Tea test");console.log("Minimal stock product created and read back");
 await go("/admin/dashboard");await text("Items running low");await page.getByRole("button",{name:"Sign out"}).click();await page.waitForURL("**/login");
 await page.getByLabel("Email",{exact:true}).fill("staff-warehouse@demo.invalid");await page.getByLabel("Password",{exact:true}).fill(fixturePass);
 await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL("**/staff/dashboard");await text("View warehouse");
 await page.getByRole("button",{name:"More",exact:true}).click();const dialog=page.getByRole("region",{name:"All workspace tools"});await dialog.waitFor();assert.equal(await dialog.getByText("Business type",{exact:true}).count(),0);assert.equal(await dialog.getByText("Dispatch stock",{exact:true}).count(),0);
 await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await width();
 assert.deepEqual(pageErrors,[]);
 console.log("PASS actual signup, owner selection, kitchen navigation, mobile More, locked restaurant setup, separate Kiryana selection, persistent Roman Urdu, minimal stock creation, inherited staff controls, zero page errors and layout widths");
}catch(e){console.error("At",new URL(page.url()).pathname,"Page errors:",pageErrors.join(";").slice(0,250));throw e;}finally{await browser.close();}

