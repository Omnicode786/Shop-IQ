/** Test only with the same explicit disposable local DB and local server as other ShopIQ harnesses. */
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import { assertLocalDemoTarget } from "../prisma/seed-guard";

async function main(){
  assertLocalDemoTarget();
  const origin = new URL(process.env.SHOPIQ_SHIFT_ORIGIN||"");
  assert.ok(origin.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(origin.hostname)&&origin.pathname==="/"&&!origin.search&&!origin.username&&!origin.password);
  const db = new PrismaClient();
  try {
    const run = randomUUID().slice(0,12), pw=randomBytes(20).toString("base64url"), passwordHash=await bcrypt.hash(pw,8);
    const shop = await db.shop.create({data:{name:"Shifts QA "+run,city:"Karachi",businessType:"RETAIL"}});
    const foreign = await db.shop.create({data:{name:"Foreign shifts QA "+run,city:"Karachi",businessType:"RETAIL"}});
    const actor = async(shopId:string,role:"ADMIN"|"MANAGER"|"STAFF",name:string)=>{
      const email=name.toLowerCase()+"-"+run+"@test.invalid";
      const user=await db.user.create({data:{shopId,name,email,passwordHash,role}});
      const r=await fetch(origin.origin+"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password:pw})});
      assert.equal(r.status,200,"signed in test actor");const cookie=r.headers.get("set-cookie")?.split(";")[0];assert.ok(cookie);return {user,cookie};
    };
    const owner=await actor(shop.id,"ADMIN","owner"), manager=await actor(shop.id,"MANAGER","lead"), a=await actor(shop.id,"STAFF","staffa"), b=await actor(shop.id,"STAFF","staffb"), stranger=await actor(foreign.id,"ADMIN","foreign");
    type Actor = typeof owner;
    const call = async(who:Actor|null,body?:unknown,day="2027-01-01") => {
      const headers = {"Content-Type":"application/json", ...(who?{cookie:who.cookie}:{})};
      const r=await fetch(origin.origin+"/api/shifts?week="+encodeURIComponent(day),{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined});
      return {status:r.status, data:await r.json(),headers:r.headers};
    };
    const add=(staffId:string,fields:Record<string,unknown>={})=>({action:"add",staffId,kind:"SHIFT",requestKey:randomUUID(),day:"2027-01-01",start:"09:00",end:"12:00",...fields});
    assert.equal((await call(null)).status,401);
    assert.equal((await call(owner,undefined,"2027-02-30")).status,400);
    assert.equal((await call(a,add(a.user.id))).status,403);
    assert.equal((await call(b,add(a.user.id,{kind:"UNAVAILABLE",wholeDay:true}))).status,403);
    assert.equal((await call(owner,add(stranger.user.id))).status,404);
    assert.equal((await call(manager,add(owner.user.id))).status,403);
    const request=add(a.user.id,{label:"Counter"});
    const first=await call(owner,request); assert.equal(first.status,200);
    const idem=await call(owner,request); assert.equal(idem.status,200); assert.equal(idem.data.id,first.data.id);
    assert.equal((await call(owner,{...request,end:"11:00"})).status,409);
    assert.equal((await call(owner,add(a.user.id,{start:"11:00",end:"13:00"}))).status,409);
    assert.equal((await call(owner,add(a.user.id,{start:"12:00",end:"15:00"}))).status,200);
    assert.equal((await call(a,add(a.user.id,{kind:"UNAVAILABLE",wholeDay:true}))).status,409);
    const absence=await call(b,add(b.user.id,{kind:"UNAVAILABLE",wholeDay:true,label:"REDACT_THIS_REASON"})); assert.equal(absence.status,200);
    assert.equal((await call(owner,add(b.user.id))).status,409);
    const my=await call(b);assert.equal(my.status,200);assert.match(my.headers.get("cache-control")||"",/no-store/);assert.equal(my.data.rows.length,1);assert.equal(my.data.rows[0].kind,"UNAVAILABLE");assert.equal(my.data.rows[0].label,null);assert.equal(my.data.staff.length,0);
    assert.equal((await call(a)).data.rows.length,2);
    assert.equal((await call(stranger)).data.rows.length,0);
    assert.equal((await call(stranger,{action:"cancel",id:first.data.id})).status,404);
    assert.equal((await call(b,{action:"cancel",id:first.data.id})).status,404);
    assert.equal((await call(a,{action:"cancel",id:first.data.id})).status,403);
    assert.equal((await call(b,{action:"cancel",id:absence.data.id})).status,200);
    assert.equal((await call(owner,add(b.user.id))).status,200);
    const concurrent=await Promise.all([call(owner,add(b.user.id,{start:"14:00",end:"18:00"})),call(manager,add(b.user.id,{start:"15:00",end:"17:00"}))]);
    assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
    const night=await call(owner,add(a.user.id,{day:"2027-01-03",start:"23:00",end:"04:00",overnight:true}));assert.equal(night.status,200);
    assert.equal((await call(owner,undefined,"2027-01-04")).data.rows[0].id,night.data.id);
    assert.equal((await call(owner,{action:"cancel",id:first.data.id})).status,200);
    assert.equal((await call(owner,{action:"cancel",id:first.data.id})).status,200);
    assert.equal((await call(owner,request)).data.cancelled,true);
    assert.equal((await call(owner,add(a.user.id))).status,200);
    // Database ownership constraint rejects direct cross-tenant references, not just HTTP checks.
    await assert.rejects(db.staffRoster.create({data:{shopId:shop.id,staffId:stranger.user.id,kind:"SHIFT",requestKey:randomUUID(),
      startsAt:new Date("2027-01-01T04:00:00Z"),endsAt:new Date("2027-01-01T05:00:00Z"),createdBy:owner.user.id}}),{code:"P2003"});
    console.log("PASS: real roster HTTP lifecycle, owner/manager/staff/tenant gates, idempotence, 2 simultaneous conflicting assignments, availability, overnight boundary, DB tenant FK.");
  } finally {await db.$disconnect()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
