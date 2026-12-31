/** Playwright end-to-end with isolated loopback app and test-only workspace. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const origin=new URL(process.env.SHOPIQ_SHIFT_ORIGIN||"");
if(process.env.SHOPIQ_QA_DISPOSABLE!=="YES"||origin.protocol!=="http:"||!["127.0.0.1","localhost"].includes(origin.hostname))throw Error("Disposable local QA only.");
const require=createRequire(import.meta.url);
const {chromium}=require(require.resolve("playwright",{paths:[process.env.SHOPIQ_PLAYWRIGHT_DIR||process.cwd()]}));
const browser=await chromium.launch({channel:process.env.SHOPIQ_BROWSER_CHANNEL||"chrome",headless:true});
const cfg={viewport:{width:390,height:844},baseURL:origin.origin,reducedMotion:"reduce"};
const ctx=await browser.newContext(cfg), staff=await browser.newContext(cfg);
const owner=await ctx.newPage(), worker=await staff.newPage();
ctx.setDefaultTimeout(100000);staff.setDefaultTimeout(100000);
const password=randomUUID(), email=randomUUID()+"@test.invalid";
const error=[];
owner.on("pageerror",e=>error.push(e.message));worker.on("pageerror",e=>error.push(e.message));
async function action(c,path,method,data){const r=await c.request.fetch(path,{method,data,timeout:120000});assert.ok(r.ok(),path+" "+r.status());return r.json()}
async function width(p){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Mobile layout overflow")}
async function capture(p,name){const dir=process.env.SHOPIQ_QA_SCREENSHOTS;if(dir){await mkdir(dir,{recursive:true});await p.screenshot({path:join(dir,name+".png"),animations:"disabled",fullPage:true})}}
try {
  await action(ctx,"/api/auth/signup","POST",{shopName:"Roster browser QA",name:"Print QA owner",email:randomUUID()+"@test.invalid",password});
  await action(ctx,"/api/workspace","PATCH",{businessType:"KIRYANA"});
  await action(ctx,"/api/staff","POST",{name:"QA cashier",email,password,role:"STAFF"});
  await owner.goto("/admin/dashboard");await owner.getByRole("button",{name:"More",exact:true}).click();
  await owner.getByRole("link",{name:"Team shifts",exact:true}).click();await owner.waitForURL("**/admin/shifts");
  await owner.getByRole("button",{name:"Add entry"}).click();
  await owner.getByLabel("Team member").selectOption({label:"QA cashier"});
  await owner.getByLabel("Starts",{exact:true}).fill("11:00");await owner.getByLabel("Ends",{exact:true}).fill("17:00");
  await capture(owner,"shifts-form-mobile");await width(owner);
  await owner.getByRole("button",{name:"Save entry"}).click();
  await owner.getByText("Shift added.",{exact:true}).waitFor();await owner.getByRole("heading",{name:"QA cashier",exact:true}).waitFor();
  await capture(owner,"shifts-owner-mobile");await width(owner);
  await action(staff,"/api/auth/login","POST",{email,password});
  await worker.goto("/staff/shifts");await worker.getByRole("heading",{name:"My shifts"}).waitFor();
  await worker.getByText("11:00 – 17:00",{exact:true}).waitFor();assert.equal(await worker.getByRole("button",{name:/Remove/}).count(),0);
  await worker.getByRole("button",{name:"Mark unavailable"}).click();
  await worker.getByRole("button",{name:"Save entry"}).click();
  await worker.getByText("There is already a shift. Arrange a change with a manager first.",{exact:true}).waitFor();
  await worker.getByRole("button",{name:"Close editor"}).click();
  const selected=await worker.locator("button[data-day][aria-pressed=true]").getAttribute("data-day");
  const all=worker.locator("button[data-day]");const last=await all.last().getAttribute("data-day");
  if(selected===last){await worker.getByRole("button",{name:"Next week"}).click();await worker.getByRole("button",{name:"Mark unavailable"}).waitFor()}
  else {const next=await worker.locator("button[data-day]").evaluateAll(nodes=>nodes.find((node,i)=>nodes[i-1]?.getAttribute("aria-pressed")==="true")?.getAttribute("data-day"));assert.ok(next);await worker.locator('button[data-day="'+next+'"]').click()}
  await worker.getByRole("button",{name:"Mark unavailable"}).click();await worker.getByRole("button",{name:"Save entry"}).click();
  await worker.getByText("Unavailable time saved.",{exact:true}).waitFor();await worker.getByRole("heading",{name:"You",exact:true}).waitFor();
  await capture(worker,"shifts-worker-mobile");await width(worker);assert.deepEqual(error,[]);
  console.log("PASS: home to roster, owner schedules, staff sees only own shift, unavailable conflict visibly rejected, own unavailable saved, mobile width and no JS errors.");
} catch(e) {console.error(String(e?.message||e).split("\n")[0]);process.exitCode=1;}
finally {await browser.close()}
