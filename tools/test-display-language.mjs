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
// Optional Arabic-script web fonts are external to this Roman-script test. Use system fallbacks
// in this hermetic test so Next dev does not reject a blocked stylesheet during navigation.
await ctx.route("https://fonts.googleapis.com/css2?*",route=>route.fulfill({status:200,contentType:"text/css",body:"/* use installed system fonts */"}));
const page=await ctx.newPage(),problems=[];page.on("pageerror",e=>problems.push({path:new URL(page.url()).pathname,name:e.name,message:e.message,stack:e.stack}));
if(process.env.SHOPIQ_LOCALE_TEST_DEBUG){page.on("console",m=>{if(["error","warning"].includes(m.type()))console.warn("console",new URL(page.url()).pathname,m.type(),m.text().slice(0,7000));});page.on("requestfailed",r=>console.warn("req fail",r.method(),new URL(r.url()).pathname,r.failure()?.errorText));await page.addInitScript(()=>{window.addEventListener("unhandledrejection",e=>console.warn("unhandled promise:",e.reason?.type,e.reason?.target?.constructor?.name,e.reason?.target?.src));});}
page.setDefaultTimeout(35000);page.setDefaultNavigationTimeout(100000);
const go=async path=>{const r=await page.goto(path,{waitUntil:"networkidle"});assert.ok(r&&r.ok(),path+" "+r?.status());};
const see=async text=>{await page.getByText(text,{exact:true}).and(page.locator(":visible")).first().waitFor({state:"visible"});};
const lang=async code=>await page.waitForFunction(code=>document.documentElement.lang===code,code);
// Browser fetch uses the same Secure-cookie rules on loopback as the rendered app.
// Node's APIRequestContext does not send a Secure authentication cookie over HTTP.
async function api(path,data){const result=await page.evaluate(async ({path,data})=>{const r=await fetch(path,{credentials:"same-origin",cache:"no-store",...(data?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})});return {status:r.status,value:await r.json()};},{path,data});assert.ok(result.status>=200&&result.status<300,path+" HTTP "+result.status+": "+String(result.value.error??""));return result.value;}
async function fixtureLogin(name){await api("/api/auth/login",{email:name+"@demo.invalid",password:process.env.SHOPIQ_DEMO_PASSWORD});}
try{
 await go("/");await page.getByRole("button",{name:/Switch to Roman Urdu/}).click();await lang("ur-Latn");await see("Aap ka business kya hai?");await see("Godown aur wholesale");
 for(const path of ["/","/login","/signup"]){const html=await(await ctx.request.get(path)).text();assert.match(html,/<html[^>]*lang="ur-Latn"/);}
 await go("/signup");await see("Apna account banayein");await page.getByLabel("Business ka naam").fill("Roman locale test");
 await go("/login");await see("Welcome back");await page.getByLabel("Email",{exact:true}).fill("missing@demo.invalid");await page.getByLabel("Password",{exact:true}).fill("not-the-password");await page.getByRole("button",{name:"Sign in karein",exact:true}).click();await see("Email ya password theek nahi.");
 await page.getByLabel("Email",{exact:true}).fill("restaurant@demo.invalid");await page.getByLabel("Password",{exact:true}).fill(process.env.SHOPIQ_DEMO_PASSWORD);await page.getByRole("button",{name:"Sign in karein",exact:true}).click();await page.waitForURL("**/admin/dashboard");await lang("ur-Latn");
 // The real editor starts with essential fields, with recipe details on its second tab.
 await go("/admin/restaurant?view=menu");await see("Restaurant ka counter");await page.getByRole("button",{name:"Khana add karein",exact:true}).click();
 const dish=page.getByRole("dialog",{name:"Khana add karein"});await dish.waitFor({state:"visible"});
 await dish.getByLabel("Khanay ka naam",{exact:true}).waitFor({state:"visible"});await dish.getByLabel("Price · Rs",{exact:true}).waitFor({state:"visible"});
 assert.equal(await dish.getByRole("button",{name:"Naam aur price"}).getAttribute("aria-pressed"),"true");
 assert.equal(await dish.getByLabel("Ingredient",{exact:true}).isVisible(),false,"Recipe details should stay out of the essential form");
 await dish.getByRole("button",{name:"Recipe aur extras",exact:true}).click();
 await dish.getByText("Har plate ke ingredients",{exact:true}).waitFor({state:"visible"});
 const ingredients=dish.getByLabel("Ingredient",{exact:true});await ingredients.waitFor({state:"visible"});assert.equal(await ingredients.locator('option[value=""]').innerText(),"Ingredient chunein");
 await dish.getByRole("button",{name:"Close karein",exact:true}).click();await dish.waitFor({state:"hidden"});await see("Doodh patti");
 // Exercise the customer-facing menu language with the locally seeded restaurant, not a merchant.
 await api("/api/restaurant",{action:"direct",open:true});
 const info=await api("/api/restaurant");await go("/order/"+info.profile.publicCode+"?table=QA4");await page.getByText(/Payment yahan nahi hogi/).waitFor();await see("Doodh patti");
 const langs=page.getByRole("button",{name:"Zaban badlein"});await langs.click();await lang("en");await page.getByText(/No payment is taken here/).waitFor();await page.getByRole("button",{name:"Change display language"}).click();await lang("ur-Latn");
 await go("/admin/restaurant?view=kitchen");await see("Har 10 second baad update hota hai");
 await go("/admin/growth");await see("Customers ko wapas bulayein");await page.getByRole("button",{name:"Offer banayein",exact:true}).click();
 const offer=page.getByRole("dialog",{name:"Offer banayein"});await offer.waitFor({state:"visible"});await offer.getByLabel("Offer ki details",{exact:true}).waitFor({state:"visible"});
 await offer.getByRole("button",{name:"Close karein",exact:true}).click();await offer.waitFor({state:"hidden"});
 await go("/admin/shifts");await page.getByRole("button",{name:"Agla hafta"}).waitFor();await see("Team ki shifts");
 await fixtureLogin("warehouse");await go("/admin/warehouse");await see("Godown ka counter");await page.getByRole("button",{name:"Maal rakhne ki jagah add karein",exact:true}).click();
 const location=page.getByRole("dialog",{name:"Maal rakhne ki jagah add karein"});await location.waitFor({state:"visible"});await location.getByLabel("Jagah ka naam",{exact:true}).waitFor({state:"visible"});
 await location.getByRole("button",{name:"Close karein",exact:true}).click();await location.waitFor({state:"hidden"});
 await fixtureLogin("kiryana");await go("/admin/restock");await see("Kya mangwana hai");await see("Atta bag 5 kg");
 // Never consume stock needed by other suites: create one uniquely named local-only sample.
 const name="Chai QA "+randomUUID().slice(0,8);await api("/api/products",{name,sku:"L10N-"+randomUUID(),unit:"cup",costPrice:25,salePrice:50,taxRate:0,discountRate:0,stockQty:1,reorderLevel:0});
 const desk=await api("/api/counter?q="+encodeURIComponent(name));assert.ok(Array.isArray(desk.products),"Counter must return products");const product=desk.products.find(p=>p.name===name);assert.ok(product,"New fixture not found");
 const {receipt}=await api("/api/counter",{requestId:randomUUID(),lines:[{productId:product.id,quantity:1,expectedPaisa:5000}]});
 await go("/print/invoice/"+receipt.id);await see("Sale ki receipt");await see("Print preview");await see(product.name);assert.ok((await page.locator(".iqp-sheet").innerText()).includes("PKR"));
 await go("/admin/billing");await see("Pichlay bills");await see("Ek item ka bill banayein, phir payment ya status update karein. Bill cancel karne par stock wapas add hoga aur is bill ke baqi paisay khatam ho jayenge.");await page.getByText("Total aur details dekhein",{exact:true}).click();await see("Baqi paisay");
 await go("/admin/counter");await see("Naya bill");await page.getByRole("button",{name:/Zaban: Roman Urdu/}).click();await lang("en");await see("Quick counter");await page.reload();await lang("en");await see("Quick counter");
 // A second visit through the warmed protected route must not stick on sign-in.
 await page.evaluate(async()=>{await fetch("/api/auth/logout",{method:"POST",redirect:"manual"});});
 await go("/admin/dashboard");await page.getByLabel("Email",{exact:true}).fill("kiryana@demo.invalid");await page.getByLabel("Password",{exact:true}).fill(process.env.SHOPIQ_DEMO_PASSWORD);
 await page.getByRole("button",{name:"Sign in",exact:true}).click();await page.waitForURL("**/admin/dashboard");
 await page.evaluate(async()=>{await fetch("/api/auth/logout",{method:"POST",redirect:"manual"});});
 await go("/signup");await page.getByLabel("Business name").fill("Test shop "+randomUUID().slice(0,8));await page.getByLabel("Your name").fill("Test Owner");await page.getByLabel("Email",{exact:true}).fill("locale-"+randomUUID()+"@demo.invalid");await page.getByLabel("Password (at least 8 characters)").fill(randomUUID());
 await page.getByRole("button",{name:"Create workspace"}).click();await page.waitForURL("**/admin/setup");await see("What kind of business do you run?");
 assert.deepEqual(problems,[]);console.log("PASS: switch, SSR language, public/signup/login feedback, restaurant form/kitchen, growth, shifts, warehouse form, restock, item preservation, printed receipt, switch back and reload, warm auth, fresh signup.");
}catch(e){console.error("Page:",new URL(page.url()).pathname, "errors:",problems);throw e;}finally{await browser.close();}
