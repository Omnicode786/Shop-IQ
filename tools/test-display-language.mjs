/** Real browser, local seeded QA database only. Does not contact a hosted tenant. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {randomUUID} from "node:crypto";
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const base=process.env.SHOPIQ_TEST_BASE_URL;
if(!base || new URL(base).hostname!=="127.0.0.1" || process.env.SHOPIQ_SEED_LOCAL!=="yes" || !process.env.SHOPIQ_DEMO_PASSWORD) throw Error("Local seeded test instance required");
const browser=await chromium.launch({headless:true,...(process.env.CHROME_EXE?{executablePath:process.env.CHROME_EXE}:{}),args:["--no-sandbox","--disable-dev-shm-usage"]});
const ctx=await browser.newContext({baseURL:base,viewport:{width:390,height:844},reducedMotion:"reduce"});
const page=await ctx.newPage(),problems=[];page.on("pageerror",e=>problems.push(e.message));
page.setDefaultTimeout(35000);page.setDefaultNavigationTimeout(100000);
const go=async path=>{const r=await page.goto(path,{waitUntil:"domcontentloaded"});assert.ok(r&&r.ok(),path+" "+r?.status());};
const see=async text=>{await page.getByText(text,{exact:true}).first().waitFor({state:"visible"});};
const lang=async code=>await page.waitForFunction(code=>document.documentElement.lang===code,code);
async function fixtureLogin(name){const r=await ctx.request.post("/api/auth/login",{data:{email:name+"@demo.invalid",password:process.env.SHOPIQ_DEMO_PASSWORD}});assert.ok(r.ok(),r.status());}
try{
 await go("/");await page.getByRole("button",{name:/Switch to Roman Urdu/}).click();await lang("ur-Latn");await see("Aap ka karobar kya hai?");await see("Godown aur thok");
 for(const path of ["/","/login","/signup"]){const html=await(await ctx.request.get(path)).text();assert.match(html,/<html[^>]*lang="ur-Latn"/);}
 await go("/signup");await see("Apna khata banayein");await page.getByLabel("Karobar ka naam").fill("Roman locale test");
 await go("/login");await see("Khush aamdeed");await page.getByLabel("Email",{exact:true}).fill("missing@demo.invalid");await page.getByLabel("Password",{exact:true}).fill("not-the-password");await page.getByRole("button",{name:"Sign in karein",exact:true}).click();await see("Email ya password sahi nahin.");
 await page.getByLabel("Email",{exact:true}).fill("restaurant@demo.invalid");await page.getByLabel("Password",{exact:true}).fill(process.env.SHOPIQ_DEMO_PASSWORD);await page.getByRole("button",{name:"Sign in karein",exact:true}).click();await page.waitForURL("**/admin/dashboard");await lang("ur-Latn");
 await go("/admin/restaurant?view=menu");await see("Restaurant ka counter");await page.getByText("Khana shamil karein",{exact:true}).click();await page.getByLabel("Khanay ka naam").waitFor();await page.getByText("Har plate ka samaan",{exact:true}).click();await page.getByText("Samaan chunein",{exact:true}).first().waitFor({state:"attached"});await see("Doodh patti");
 await go("/admin/restaurant?view=kitchen");await see("Har 10 second baad taaza hota hai");
 await go("/admin/growth");await see("Gahakon ko wapas bulayein");await page.getByText("Offer banayein",{exact:true}).click();await page.getByLabel("Offer ki tafseel").waitFor();
 await go("/admin/shifts");await page.getByRole("button",{name:"Agla hafta"}).waitFor();await see("Team ki shifts");
 await fixtureLogin("warehouse");await go("/admin/warehouse");await see("Godown ka counter");await page.getByText("Maal rakhne ki jagah banayein",{exact:true}).click();await page.getByLabel("Jagah ka naam").waitFor();
 await fixtureLogin("kiryana");await go("/admin/restock");await see("Kya khareedein");await see("Atta bag 5 kg");
 const product=(await(await ctx.request.get("/api/counter")).json()).products.find(p=>p.stockQty>0);
 const sale=await ctx.request.post("/api/counter",{data:{requestId:randomUUID(),lines:[{productId:product.id,quantity:1,expectedPaisa:Math.round(Number(product.salePrice)*100)}]}});assert.ok(sale.ok(),"QA fixture sale "+sale.status());const {receipt}=await sale.json();
 await go("/print/invoice/"+receipt.id);await see("Farokht ki raseed");await see("Print ka namoona");await see(product.name);assert.ok((await page.locator(".iqp-sheet").innerText()).includes("PKR"));
 await go("/admin/counter");await see("Bill banayein");await page.getByRole("button",{name:/Zaban: Roman Urdu/}).click();await lang("en");await see("Quick counter");await page.reload();await lang("en");await see("Quick counter");
 assert.deepEqual(problems,[]);console.log("PASS: switch, SSR language, public/signup/login feedback, restaurant form/kitchen, growth, shifts, warehouse form, restock, item preservation, printed receipt, switch back and reload.");
}finally{await browser.close();}
