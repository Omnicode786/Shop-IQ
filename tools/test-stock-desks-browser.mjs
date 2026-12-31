// Optional Playwright smoke. Requires an isolated loopback server backed by a disposable DB.
import assert from "node:assert/strict";
// Playwright error call logs may contain fictional sign-in cookies. Report only the first line.
process.on("uncaughtException",e=>{console.error(String(e?.message||e).split("\n")[0]);process.exitCode=1;});
import {randomUUID} from "node:crypto";
import {createRequire} from "node:module";
import {resolve,join} from "node:path";
import {mkdir} from "node:fs/promises";
const origin=new URL(process.env.SHOPIQ_QA_ORIGIN||"http://127.0.0.1:4326");
if(process.env.SHOPIQ_QA_DISPOSABLE!=="YES"||origin.protocol!=="http:"||!["localhost","127.0.0.1"].includes(origin.hostname))throw Error("Use disposable loopback QA only.");
const req=createRequire(import.meta.url);const {chromium}=req(requirePath());
function requirePath(){return req.resolve("playwright",{paths:[process.env.SHOPIQ_PLAYWRIGHT_DIR||process.cwd()]});}
const browser=await chromium.launch({channel:process.env.SHOPIQ_BROWSER_CHANNEL||"chrome",headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},baseURL:origin.origin});
const page=await context.newPage(),run=randomUUID();
context.setDefaultTimeout(120000);page.setDefaultTimeout(120000);
async function snap(name){if(process.env.SHOPIQ_QA_SCREENSHOTS){const dir=resolve(process.env.SHOPIQ_QA_SCREENSHOTS);await mkdir(dir,{recursive:true});await page.screenshot({path:join(dir,name+".png"),fullPage:true});}}
async function action(path,data,method="POST"){const r=await context.request.fetch(path,{method,data,timeout:180000});assert.ok(r.ok(),path+" "+r.status());return r.json();}
try{
 await action("/api/auth/signup",{shopName:"Browser QA",name:"QA cashier",email:run+"@example.invalid",password:randomUUID()});
 await action("/api/workspace",{businessType:"WHOLESALE"},"PATCH");
 await action("/api/products",{name:"Brown tea pack",sku:"TEA-25",barcode:"TEA25",salePrice:250,unit:"pack",stockQty:4});
 await page.goto("/admin/dashboard");await page.getByRole("link",{name:/Make a sale/i}).first().click();
 await page.getByRole("heading",{name:"Quick counter"}).waitFor();
 await page.getByRole("button",{name:/Brown tea pack/}).click();
 const input=page.getByPlaceholder("Scan barcode or type a name");await input.fill("TEA25");await input.press("Enter");
 await page.getByText("Rs 500",{exact:true}).waitFor();await page.getByRole("button",{name:/^Brown tea pack/}).first().waitFor();await snap("counter-cart-mobile");
 await page.getByRole("button",{name:"Cash received · save bill"}).click();await page.getByText(/Cash sale saved/).waitFor();
 console.log("Cash sale saved in browser");const receiptPromise=context.waitForEvent("page");await page.getByRole("link",{name:/Print receipt/}).click();const popup=await receiptPromise;await popup.waitForLoadState("domcontentloaded");assert.match(popup.url(),/\/print\/invoice\//);await popup.getByText(/Brown tea pack/i).first().waitFor();await popup.close();console.log("Printed receipt preview verified");
 await page.goto("/admin/warehouse?view=receive");await page.getByRole("button",{name:/^Brown tea pack/}).first().waitFor();await page.locator("summary").filter({hasText:"Add storage location"}).click();await page.getByLabel("Location name").fill("Rack B");await page.getByRole("button",{name:"Add",exact:true}).click();await page.getByText("Location ready: Rack B").waitFor();console.log("Created storage location");
 await page.getByRole("button",{name:/Brown tea pack/}).click();await page.getByLabel("Receive into").selectOption({label:"Rack B"});await page.getByLabel("Quantity",{exact:true}).fill("8");await snap("warehouse-receive-mobile");
 await page.getByRole("button",{name:"Save receive",exact:true}).click();await page.getByText(/Saved · 8 pack · Brown tea pack/).waitFor();
 await page.getByRole("button",{name:"Transfer",exact:true}).click();await page.getByRole("button",{name:/Brown tea pack/}).click();await page.getByLabel("From",{exact:true}).selectOption({label:"Rack B"});await page.getByLabel("To",{exact:true}).selectOption({label:"Shop floor"});await page.getByLabel("Quantity",{exact:true}).fill("3");
 await page.getByRole("button",{name:"Save transfer",exact:true}).click();await page.getByText(/Saved · 3 pack · Brown tea pack/).waitFor();
 const {products}=await (await context.request.get("/api/warehouse?q=TEA-25")).json();assert.equal(products[0].stockQty,10);assert.equal(Object.values(products[0].balances)[0],5);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Mobile horizontal overflow");
 console.log("PASS mobile browser: home → counter → scan → cash sale → printed receipt; receive → transfer with stock reconciliation.");
} catch(e){const route=new URL(page.url()).pathname;const heading=await page.locator("h1").first().textContent({timeout:1500}).catch(()=>"");await snap("failed-stage").catch(()=>{});console.error("Failed UI stage "+route+" ("+heading+"): "+String(e?.message||e).split("\n")[0]);process.exitCode=1;} finally{await browser.close();}
