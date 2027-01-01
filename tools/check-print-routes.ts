/** Opt-in integration, disposable loopback demo DB + local dev server only.
 * SHOPIQ_SEED_LOCAL=yes DATABASE_URL=postgres://.../shopiq_test... SHOPIQ_PRINT_ORIGIN=http://127.0.0.1:... node --import tsx tools/check-print-routes.ts
 * Adds its own isolated synthetic tenants to the disposable DB and never touches existing shop records.
 */
import { PrismaClient, type WorkspaceBusinessType } from "@prisma/client";
import bcrypt from "bcryptjs";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { assertLocalDemoTarget } from "../prisma/seed-guard";
async function main(){
  assertLocalDemoTarget();
  const base=new URL(process.env.SHOPIQ_PRINT_ORIGIN||"");
  assert.ok(base.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(base.hostname)&&base.pathname==="/"&&!base.search&&!base.username&&!base.password);
  const db=new PrismaClient(); const run=randomUUID().slice(0,12); const pw=randomBytes(20).toString("base64url");const passwordHash=await bcrypt.hash(pw,8);
  try{
    async function actor(label:string,businessType:WorkspaceBusinessType){
      const email="print-"+label.toLowerCase()+"-"+run+"@test.invalid";
      const shop=await db.shop.create({data:{name:"Print QA "+label,city:"Karachi",businessType,users:{create:{name:"Test cashier",email,passwordHash,role:"ADMIN"}}},select:{id:true}});
      const response=await fetch(base.origin+"/api/auth/login",{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password:pw})});
      if(response.status!==200){const err=await response.json().catch(()=>({error:"non-JSON response"}));throw Error("Local QA login failed: "+response.status+" "+err.error);}const cookie=response.headers.get("set-cookie")?.split(";")[0];assert.ok(cookie);
      return {id:shop.id,cookie};
    }
    let one=await actor("A","RETAIL");const other=await actor("B","RETAIL");
    const api=async(path:string,data?:unknown,method?:string)=>{const r=await fetch(base.origin+path,{redirect:"manual",method:method||(data?"POST":"GET"),headers:{cookie:one.cookie,"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});const j=await r.json();assert.ok(r.ok,path+" "+r.status+" "+String(j?.error||""));return j};
    async function view(kind:string,id:string,contains:string[],not:string[]=[]){
      const uri=base.origin+"/print/"+kind+"/"+encodeURIComponent(id);
      const r=await fetch(uri,{redirect:"manual",headers:{cookie:one.cookie}});const h=await r.text();assert.equal(r.status,200,kind+" expected 200");
      assert.match(r.headers.get("cache-control")||"",/no-store|private/);
      for(const s of contains)assert.ok(h.includes(s),kind+" missing "+s);
      for(const s of not)assert.ok(!h.includes(s),kind+" unexpectedly printed "+s);
      const f=await fetch(uri,{redirect:"manual",headers:{cookie:other.cookie}});const fh=await f.text();assert.equal(f.status,404,kind+" foreign tenant");assert.ok(!fh.includes('class="iqp-sheet"')&&!fh.includes('class="iqp-label"'));
      const anon=await fetch(uri,{redirect:"manual"});assert.ok([303,307,308].includes(anon.status)&&anon.headers.get("location")?.endsWith("/login"),"anonymous "+kind);
    }
    const p=(await api("/api/products",{name:"QA Tea pack "+run,sku:"TEA-01",barcode:"0019452800123",stockQty:8,costPrice:3,salePrice:25.5})).product;
    await view("label",p.id,[p.name,"Code 128: 0019452800123"]);
    const sale=await api("/api/counter",{requestId:randomUUID(),lines:[{productId:p.id,quantity:2,expectedPaisa:2550}]});
    await view("invoice",sale.receipt.id,[sale.receipt.invoiceNo,p.name,"PKR 51","Sales receipt"]);
    one=await actor("Restaurant","RESTAURANT");
    const ingredient=(await api("/api/products",{name:"QA Milk "+run,sku:"MILK-01",stockQty:8,costPrice:3,salePrice:25.5})).product;
    await api("/api/restaurant",{action:"dish",name:"Doodh chai "+run,pricePaisa:9500,recipe:[{productId:ingredient.id,units:1}],modifiers:[{name:"Elaichi",extraPaisa:500}]});
    const menu=await api("/api/restaurant");const dish=menu.menu.find((i:{name:string})=>i.name==="Doodh chai "+run);
    const ticket=await api("/api/restaurant",{action:"order",requestKey:randomUUID(),kind:"DINE_IN",tableLabel:"Table 5",cart:[{dishId:dish.id,quantity:1,modifier:"Elaichi"}]});
    await view("kitchen",ticket.id,[dish.name,"Table 5","Elaichi"],["PKR 100","costPaisa","pricePaisa","recipe"]);
    assert.equal((await fetch(base.origin+"/print/restaurant-receipt/"+ticket.id,{headers:{cookie:one.cookie}})).status,404);
    for(const state of ["COOKING","READY","CLOSED"]) await api("/api/restaurant",{action:"move",id:ticket.id,state});
    await view("restaurant-receipt",ticket.id,[dish.name,"PKR 100","Elaichi","Restaurant receipt"]);
    one=await actor("Warehouse","WAREHOUSE");
    const carton=(await api("/api/products",{name:"QA Goods "+run,sku:"GOODS-01",stockQty:8,costPrice:3,salePrice:25.5})).product;
    const move=await api("/api/warehouse",{kind:"RECEIVE",productId:carton.id,quantity:2,requestId:randomUUID(),note:"Test delivery"});
    await view("movement",move.slip.id,["Goods received",carton.name,"Test delivery","Stock after"]);
    console.log("PASS: five authenticated print routes from real local POS actions; pending receipt blocked; five foreign tenants and five anonymous requests denied; responses nonpublic.");
  } finally {await db.$disconnect()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
