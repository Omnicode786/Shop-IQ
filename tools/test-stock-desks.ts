import {strict as assert} from "node:assert";
import {test} from "node:test";
import {movementPlan,warehouseShop,counterShop,FLOOR,type MoveKind} from "../src/lib/warehouse/rules";
import {quoteUnit} from "../src/lib/warehouse/quote";
test("role of shops: godown is not a retail counter, wholesaler can do both",()=>{assert.equal(warehouseShop("WAREHOUSE"),true);assert.equal(counterShop("WAREHOUSE"),false);assert.equal(counterShop("WHOLESALE"),true);assert.equal(warehouseShop("WHOLESALE"),true);assert.equal(counterShop(null),false);assert.equal(warehouseShop("RETAIL"),false);});
test("receive + transfer + dispatch + count; floor and racks reconcile at every step",()=>{
 let qty=10;const h: Record<string,number>={};
 const apply=(...args:[MoveKind,number,string,string])=>{
   const r=movementPlan(...args,qty,h);for(const [k,v] of Object.entries(r.changes))h[k]=(h[k]||0)+v;qty=r.after;return qty-Object.values(h).reduce((s,b)=>s+b,0);};
 assert.equal(apply("RECEIVE",12,FLOOR,"rackA"),10);assert.equal(qty,22);
 assert.equal(apply("TRANSFER",4,"rackA","rackB"),10);assert.equal(h.rackA,8);assert.equal(h.rackB,4);
 assert.equal(apply("DISPATCH",5,"rackA",FLOOR),10);assert.equal(qty,17);
 assert.equal(apply("TRANSFER",2,"rackB",FLOOR),12);assert.equal(qty,17);
 assert.equal(apply("COUNT",0,"rackA",FLOOR),12);assert.equal(qty,14);
 assert.equal(apply("COUNT",6,FLOOR,FLOOR),6);assert.equal(qty,8);
});
test("invalid counts, overdraw, overflow and equal-location transfers fail",()=>{
 for(const n of [-1,NaN,.5,10000001])assert.throws(()=>movementPlan("COUNT",n,FLOOR,FLOOR,2,{}));
 assert.throws(()=>movementPlan("DISPATCH",2,FLOOR,FLOOR,3,{rackA:2}));assert.throws(()=>movementPlan("TRANSFER",1,"rackA","rackA",3,{rackA:2}));
 assert.throws(()=>movementPlan("RECEIVE",1,FLOOR,FLOOR,2147483647,{}));assert.throws(()=>movementPlan("DISPATCH",1,FLOOR,FLOOR,1,{rackA:4}));
});
test("unit quote is integer paisa and taxes after discount",()=>{assert.deepEqual(quoteUnit(99.99,10,17),{base:9999,discount:1000,tax:1530,payable:10529});assert.equal(quoteUnit(12.5,0,0).payable,1250);assert.throws(()=>quoteUnit(-1,0,0));assert.throws(()=>quoteUnit(15,101,0));});
