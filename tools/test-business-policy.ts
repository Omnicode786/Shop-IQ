import {test} from "node:test";
import assert from "node:assert/strict";
import {assertLocalDemoTarget} from "../prisma/seed-guard";
import {BUSINESS_TYPES,hasWarehouse,hasRetailCounter} from "../src/lib/business-types";
test("Demos cannot use hosted, production, tunneled, ambiguous or unconfirmed targets",()=>{
 for(const raw of ["postgresql://someone@example.net/shopiq_test","postgresql://localhost/shopiq_live","postgresql://localhost/shopiq_test?host=other","postgresql://localhost/shopiq_test?schema=tenant","postgresql://127.0.0.1/ShopIQ","postgresql://127.0.0.1/shopiq_test?hostaddr=9.9.9.9","file://localhost/shopiq_demo"])assert.throws(()=>assertLocalDemoTarget(raw,"yes"));
 assert.throws(()=>assertLocalDemoTarget("postgres://localhost/shopiq_demo","no"));assert.doesNotThrow(()=>assertLocalDemoTarget("postgres://127.0.0.1/shopiq_test","yes"));
});
test("All seven storefront presets retain appropriate cashier and warehouse access",()=>{
 assert.equal(BUSINESS_TYPES.length,7);assert.ok(hasWarehouse("WHOLESALE"));assert.ok(hasRetailCounter("WHOLESALE"));assert.ok(!hasRetailCounter("WAREHOUSE"));assert.ok(!hasRetailCounter("RESTAURANT"));assert.ok(!hasWarehouse("RETAIL"));
});