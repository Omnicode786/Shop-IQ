import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";import bcrypt from "bcryptjs";
import {assertLocalDemoTarget} from "../prisma/seed-guard";
const base=new URL(process.env.SHOPIQ_TEST_URL||"http://127.0.0.1:4326");assertLocalDemoTarget();assert.equal(base.hostname,"127.0.0.1");const db=new PrismaClient();
async function run(){
  const pw=randomUUID(),shop=await db.shop.create({data:{name:"QA Rewards",city:"Karachi",businessType:"KIRYANA"}}),hash=await bcrypt.hash(pw,6);
  const admin=await db.user.create({data:{name:"Test owner",email:randomUUID()+"@example.invalid",shopId:shop.id,role:"ADMIN",passwordHash:hash}});
  const staff=await db.user.create({data:{name:"Test staff",email:randomUUID()+"@example.invalid",shopId:shop.id,role:"STAFF",passwordHash:hash}});
  const cust=await db.customer.create({data:{shopId:shop.id,name:"Test customer"}});
  const item=await db.product.create({data:{shopId:shop.id,sku:"TST",name:"Pack",stockQty:10,salePrice:240,costPrice:100}});
  async function call(path:string,cookie:string,body?:object){const r=await fetch(new URL(path,base),{redirect:"manual",method:body?"POST":"GET",headers:{"Content-Type":"application/json",cookie},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,json:await r.json(),cookie:(r.headers.get("set-cookie")||"").split(";")[0]};}
  const c=(await call("/api/auth/login","",{email:admin.email,password:pw})).cookie, s=(await call("/api/auth/login","",{email:staff.email,password:pw})).cookie;assert.ok(c);assert.ok(s);
  const g=(body?:object,cookie=c)=>call("/api/growth",cookie,body);
  assert.equal((await g(undefined,s)).status,403);assert.equal((await g(undefined,"")).status,401);
  assert.equal((await g({action:"program",stamps:2,enabled:true,reward:"Free tea"})).status,200);
  assert.equal((await g({action:"join",customerId:cust.id,asked:false,marketing:true})).status,400);
  assert.equal((await g({action:"join",customerId:cust.id,asked:true,marketing:false})).status,200);
  const sale=()=>({requestId:randomUUID(),customerId:cust.id,lines:[{productId:item.id,quantity:1,expectedPaisa:24000}]});
  let b=sale();assert.ok((await call("/api/counter",c,b)).status<300);assert.ok((await call("/api/counter",c,b)).status<300);assert.ok((await call("/api/counter",c,sale())).status<300);
  let result=(await g()).json;assert.equal(result.customers[0].balance,2);assert.equal(result.customers[0].marketing,false);
  const id=randomUUID();const spend=(reqId:string)=>g({action:"redeem",customerId:cust.id,requestId:reqId});const arr=await Promise.all([spend(id),spend(id)]);assert.deepEqual(arr.map(r=>r.status),[200,200]);assert.equal((await spend(randomUUID())).status,409);assert.equal((await g()).json.customers[0].balance,0);
  assert.equal((await g({action:"consent",customerId:cust.id,asked:true,allow:true})).status,200);assert.equal((await g()).json.customers[0].marketing,true);
  assert.equal((await g({action:"offer",title:"Free tea",body:"With a breakfast plate",days:3})).status,200);
  const off=(await g()).json.offers[0];assert.equal(off.title,"Free tea");assert.equal((await g({action:"archive",offerId:off.id})).status,200);assert.equal((await g()).json.offers.length,0);console.log("PASS: authenticated loyalty, opt-in, paid real checkout, duplicate sale, double redemption, staff denial and marketing drafts");
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());