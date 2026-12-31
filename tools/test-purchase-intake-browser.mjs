// Optional Playwright screen check; never runs against a deployed application.
import assert from "node:assert/strict";import {randomUUID} from "node:crypto";import {createRequire} from "node:module";
const origin=new URL(process.env.SHOPIQ_QA_ORIGIN||"http://127.0.0.1:4326");
if(process.env.SHOPIQ_QA_DISPOSABLE!=="YES"||origin.protocol!=="http:"||!["localhost","127.0.0.1"].includes(origin.hostname))throw Error("Disposable local QA only.");
const load=createRequire(import.meta.url),{chromium}=load(load.resolve("playwright",{paths:[process.env.SHOPIQ_PLAYWRIGHT_DIR||process.cwd()]}));
const browser=await chromium.launch({channel:process.env.SHOPIQ_BROWSER_CHANNEL||"chrome",headless:true});const ctx=await browser.newContext({viewport:{width:1200,height:820},baseURL:origin.origin});ctx.setDefaultTimeout(120000);
const page=await ctx.newPage(),run=randomUUID();
async function api(path,method,data){const r=await ctx.request.fetch(path,{method,data,timeout:120000});assert.equal(r.status(),200,path+" returned "+r.status());return r.json();}
try{await api("/api/auth/signup","POST",{email:run+"@example.invalid",name:"QA owner",shopName:"Purchase desk QA",password:randomUUID()});
 await api("/api/workspace","PATCH",{businessType:"WHOLESALE"});const {supplier}=await api("/api/suppliers","POST",{name:"Harbour Foods QA"});
 const {product}=await api("/api/products","POST",{name:"Black tea QA",sku:"BT1",stockQty:2,costPrice:25,salePrice:50});
 await page.goto("/admin/purchases");await page.getByRole("button",{name:"Receive stock",exact:true}).click();
 const form=page.getByRole("dialog");await form.getByLabel("What happened?").selectOption("ORDERED");await form.getByLabel("Supplier",{exact:true}).selectOption(supplier.id);
 await form.getByLabel(/^Product/).selectOption(product.id);await form.getByLabel("Quantity",{exact:true}).fill("6");await form.getByLabel("Unit cost",{exact:true}).fill("25");
 await form.getByRole("button",{name:"Place order"}).click();await form.waitFor({state:"hidden"});
 const order=(await api("/api/purchases","GET")).purchases[0];assert.equal(order.status,"ORDERED");assert.equal(Number(order.dueAmount),0);
 await page.getByRole("button",{name:"Receive an existing order"}).click();await page.getByRole("button",{name:/Harbour Foods QA/}).click();
 await page.getByLabel(/Black tea QA/).fill("2");await page.getByRole("button",{name:"Confirm received quantities"}).click();
 await page.getByText(/Receipt saved/).waitFor();
 const p=(await api("/api/purchases","GET")).purchases[0];assert.equal(p.status,"PARTIAL");assert.equal(Number(p.dueAmount),50);assert.equal((await api("/api/products","GET")).products[0].stockQty,4);
 console.log("PASS browser: place purchase without stock → open existing order → receive 2 of 6 units → stock +2 and Rs50 owed.");
}catch(e){console.error("Purchase UI "+new URL(page.url()).pathname+" "+String(e?.message||e).split("\n")[0]);process.exitCode=1;}finally{await browser.close();}

