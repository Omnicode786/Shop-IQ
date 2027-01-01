import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUSINESS_TYPES,hasRetailCounter,hasWarehouse } from "../src/lib/business-types.ts";
import { BUSINESS_CARDS,navigationFor,activeDestination } from "../src/lib/workspace-display.ts";
test("Seven presets expose three daily actions without losing permitted old tools",()=>{
 for(const kind of [null,...BUSINESS_TYPES])for(const role of ["ADMIN","MANAGER","STAFF"]){
   const {root,actions,items}=navigationFor(kind,role);const paths=items.map(i=>i.module);
   assert.equal(root,role==="STAFF"?"/staff/":"/admin/");assert.equal(actions.length,3);
   assert.equal(new Set(paths).size, paths.length);
   for(const path of ["dashboard","products","customers","billing","payments","assistant","settings","overview","shifts"])assert.ok(paths.includes(path),kind+" "+path);
   for(const path of ["purchases","suppliers","reports","staff","growth","restock"])assert.equal(paths.includes(path),role!=="STAFF");
   assert.equal(paths.includes("setup"),role==="ADMIN" && kind===null);
   for(const a of actions) assert.ok(a.urdu && a.icon && a.label);
   if(!hasRetailCounter(kind))assert.ok(!paths.includes("counter"));
   if(!hasWarehouse(kind))assert.ok(!paths.some(path=>path.startsWith("warehouse")));
   if(role==="STAFF")assert.ok(!paths.some(path=>path.startsWith("warehouse?view=")));
   if(kind!=="RESTAURANT")assert.ok(!paths.some(path=>path.startsWith("restaurant")));
 }
 assert.deepEqual(Object.keys(BUSINESS_CARDS).sort(), [...BUSINESS_TYPES].sort());
});
test("A manager inherits the business type and cannot configure it",()=>{
 const {items}=navigationFor("RESTAURANT","MANAGER");
 assert.ok(!items.some(i=>i.module==="setup"));
 assert.deepEqual(items.slice(1,4).map(i=>i.module),["restaurant?view=orders","restaurant?view=kitchen","restaurant?view=menu"]);
});
test("An unconfigured staff shop keeps a working regular billing destination",()=>{
 assert.equal(navigationFor(null,"STAFF").actions[0].module,"billing");
});
test("A full dashboard snapshot is loaded only on the explicit overview, not the daily home",()=>{
 const path=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.doesNotMatch(path("src/components/workspace/day-home.tsx"),/getDashboardSnapshot/);
 for(const role of ["admin","staff"])assert.match(path("src/app/"+role+"/overview/page.tsx"),/getDashboardSnapshot/);
});


import { karachiWorkday } from "../src/lib/local-workday.ts";
test("Shop day changes at Karachi midnight, not server midnight",()=>{
 const a=karachiWorkday(new Date("2027-01-01T18:59:59.999Z")), b=karachiWorkday(new Date("2027-01-01T19:00:00Z"));
 assert.equal(a.gte.toISOString(),"2026-12-31T19:00:00.000Z");assert.equal(a.lt.toISOString(),b.gte.toISOString());
});

test("Warehouse view navigation highlights exactly the selected operation",()=>{
 for(const kind of ["WAREHOUSE","WHOLESALE"]){
  for(const role of ["ADMIN","MANAGER"]){
   const {root,items}=navigationFor(kind,role);
   for(const view of ["receive","dispatch","transfer","count"]){
    assert.equal(activeDestination(items,root,root+"warehouse",view)?.module,"warehouse?view="+view);
   }
  }
  assert.ok(!navigationFor(kind,"STAFF").items.some(item=>item.module==="warehouse?view=count"));
 }
 const generic={module:"warehouse",label:"Warehouse",urdu:"Godown",icon:"warehouse"};
 const count={module:"warehouse?view=count",label:"Count",urdu:"Stock count",icon:"stock"};
 assert.equal(activeDestination([generic,count],"/admin/","/admin/warehouse","count"),count);
 assert.equal(activeDestination([generic,count],"/admin/","/admin/warehouse","receive"),generic);
});
