import {reserve} from "../src/lib/restaurant/reservations";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";import {PrismaClient} from "@prisma/client";import bcrypt from "bcryptjs";
import {assertLocalDemoTarget} from "../prisma/seed-guard";
const url=new URL(process.env.SHOPIQ_TEST_URL||"http://127.0.0.1:4326");assert.equal(url.hostname,"127.0.0.1");assertLocalDemoTarget();const db=new PrismaClient();
async function run(){const pass=randomUUID(),hash=await bcrypt.hash(pass,4);
 const shop=await db.shop.create({data:{name:"QA Type Switch",city:"Karachi",users:{create:["ADMIN","STAFF"].map((role,i)=>({role:role as "ADMIN"|"STAFF",email:randomUUID()+"@example.invalid",name:"QA "+i,passwordHash:hash}))}},include:{users:true}});
 async function login(role:"ADMIN"|"STAFF"){const u=shop.users.find(x=>x.role===role)!;const r=await fetch(new URL("/api/auth/login",url),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:u.email,password:pass})});assert.equal(r.status,200);return (r.headers.get("set-cookie")||"").split(";")[0];}
 const owner=await login("ADMIN"),staff=await login("STAFF");
 const patch=(type:string,cookie=owner)=>fetch(new URL("/api/workspace",url),{method:"PATCH",headers:{cookie,"Content-Type":"application/json"},body:JSON.stringify({businessType:type})});
 assert.equal((await patch("WAREHOUSE",staff)).status,403);assert.equal((await patch("WAREHOUSE")).status,200);
 const p=await db.product.create({data:{shopId:shop.id,sku:"BIN",name:"Carton",salePrice:120,stockQty:3}}), bin=await db.warehouseLocation.create({data:{shopId:shop.id,name:"A",nameKey:"a"}});
 await db.warehouseBalance.create({data:{shopId:shop.id,productId:p.id,locationId:bin.id,quantity:3}});
 assert.equal((await patch("RETAIL")).status,409);await db.warehouseBalance.update({where:{shopId_productId_locationId:{shopId:shop.id,productId:p.id,locationId:bin.id}},data:{quantity:0}});assert.equal((await patch("RESTAURANT")).status,200);
 await db.restaurantReservation.create({data:{shopId:shop.id,requestKey:randomUUID(),guest:"QA",tableKey:"T1",party:2,startsAt:new Date(),endsAt:new Date(Date.now()+3600000)}});
 assert.equal((await patch("RETAIL")).status,409);await db.restaurantReservation.updateMany({where:{shopId:shop.id},data:{state:"CANCELLED"}});
 await db.restaurantProfile.create({data:{shopId:shop.id,publicCode:randomUUID(),directOpen:true}});assert.equal((await patch("RETAIL")).status,200);
 assert.equal((await db.restaurantProfile.findUniqueOrThrow({where:{shopId:shop.id}})).directOpen,false);assert.equal((await db.product.findUniqueOrThrow({where:{id:p.id}})).stockQty,3);
 await assert.rejects(reserve(shop.id,{action:"book",guest:"QA",table:"T2",party:2,minutes:60,startsAt:new Date(Date.now()+86400000).toISOString(),requestKey:randomUUID()}),/Restaurant unavailable/);
 assert.equal(await db.restaurantReservation.count({where:{shopId:shop.id,state:"BOOKED"}}),0);
 console.log("PASS stale reservation blocked, role-gated model change, allocated bin and open booking guards, direct intake closes, stock preserved");
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());