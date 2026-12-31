import assert from "node:assert/strict";
import test from "node:test";
import { encodeLabel } from "../src/lib/printing/barcode";
import { invoiceTotals, isPrintKind, localDate, normalizeLabelValue, parseKitchenLines, printHref, printMoney } from "../src/lib/printing/document";

test("invoice uses recorded values, fractional PKR, refunds are not presented as collectible", () => {
  const i = {subtotal:"300.50", discount:10, loyaltyDiscount:5, tax:6.5, total:292, paidAmount:100, dueAmount:192, status:"PARTIAL"};
  assert.deepEqual(invoiceTotals(i,"PKR").map(t => t.value),["PKR 300.50","−PKR 10","−PKR 5","PKR 6.50","PKR 292","PKR 100","PKR 192"]);
  assert.equal(invoiceTotals({...i,status:"CANCELLED"},"PKR").some(t => t.label==="Balance"),false);
  assert.throws(() => printMoney(NaN)); assert.match(localDate(new Date("2027-01-01T23:55:00Z")),/02 Jan 2027, 04:55/);
});
test("ticket parser projects only customer-facing snapshot fields and rejects malformed lines", () => {
  const lines = [{name:"Daal",quantity:2,modifier:"Raita",pricePaisa:12550,recipe:["private"],costPaisa:3745}];
  assert.deepEqual(parseKitchenLines(lines),[{name:"Daal",quantity:2,modifier:"Raita",pricePaisa:12550}]);
  assert.equal(parseKitchenLines([{...lines[0],quantity:0}]),null); assert.equal(parseKitchenLines([]),null);
});
test("barcode data remains exact with no identifier normalization or external requests", () => {
  for(const value of ["00194528", "TEA-BAG/01", "Ab 1-2_3"]) {
    const code=encodeLabel(normalizeLabelValue(value,"other"))!;
    assert.equal(code.value,value); assert.match(code.bars,/^M10 /); assert.ok(code.modules>40);
    assert.equal(code.modules-(Math.max(...Array.from(code.bars.matchAll(/M(\d+) 0h(\d+)/g),m=>+m[1]+ +m[2]))),10);
  }
  assert.equal(normalizeLabelValue(null,"SKU-01"),"SKU-01"); assert.equal(encodeLabel(normalizeLabelValue("غیر","BAD-FALLBACK")),null);
});
test("print links escape path components; only explicit document variants supported", () => {
  assert.equal(printHref("label","a/b?"),"/print/label/a%2Fb%3F"); assert.equal(isPrintKind("kitchen"),true); assert.equal(isPrintKind("employee"),false);
});
