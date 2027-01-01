import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workspaceCopy } from "../src/lib/i18n/workspace-copy.ts";
import { reportCopy } from "../src/lib/i18n/report-copy.ts";
import { legacyCopy } from "../src/lib/i18n/legacy.ts";
import { formatLegacyCopy, legacyEnumLabel, metricWindowLabel } from "../src/lib/i18n/legacy-format.ts";
const roman = s => Object.hasOwn(legacyCopy, s) ? legacyCopy[s] : s;
const english = s => s;

test("previous bills localizes its instructions, cancellation consequences, fields, detail and paging text", () => {
  for (const phrase of ["Invoices", "Create invoices from one product line, then update payment/status details. Cancelling an invoice reverses stock and open dues.", "Open due", "Invoice total", "Paid amount", "Selected record", "All statuses", "Previous", "Next"]) {
    assert.notEqual(roman(phrase), phrase, phrase);
  }
  assert.match(roman("Create invoices from one product line, then update payment/status details. Cancelling an invoice reverses stock and open dues."), /stock wapas add hoga.*baqi paisay khatam/);
  const source=readFileSync(new URL("../src/app/admin/billing/page.tsx",import.meta.url),"utf8");
  assert.match(source,/title=\{t\("Invoices"\)\}/);
  assert.match(source,/description=\{t\("Create invoices from one product line/);
});

test("interpolation leaves user text and money byte-for-byte unchanged in either language", () => {
  const merchant = "Sale $& {0} \u{1f375}";
  assert.equal(formatLegacyCopy(english,"Update {0}",merchant),"Update "+merchant);
  assert.equal(formatLegacyCopy(roman,"Update {0}",merchant),merchant+" badlein");
  assert.equal(formatLegacyCopy(roman,"{0} due","PKR 12,340"),"PKR 12,340 baqi");
  assert.equal(legacyEnumLabel(roman,"UNPAID"),"Payment baqi hai");
  assert.equal(legacyEnumLabel(roman,merchant),merchant);
  assert.equal(metricWindowLabel(roman,"Latest active day, 03 Dec"),"Aakhri sale ka din, 03 Dec");
});

test("Roman Urdu template slots match the authored English contract", () => {
  const slots = s => [...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort();
  for (const [en, ur] of Object.entries(legacyCopy)) {
    assert.ok(ur.trim().length,en);
    for(const slot of slots(ur)) assert.ok(slots(en).includes(slot), en+" extra "+slot);
    for(const slot of slots(en)) if (en!=="{0} active day{1}") assert.ok(slots(ur).includes(slot), en+" missing "+slot);
  }
});

test("payment options retain familiar names and their original submitted values", () => {
  const source=readFileSync(new URL("../src/components/workspace/billing-flow.tsx",import.meta.url),"utf8");
  for (const [id,label] of [["BANK_TRANSFER","Bank transfer"],["CARD","Card"],["CHEQUE","Cheque"],["LOYALTY","Loyalty counter"],["POS","POS"]]) {
    assert.ok(source.includes(`value="${id}">{t("${label}")}`), id);
    assert.equal(roman(label), id==="POS" ? "POS counter" : label);
  }
  assert.ok(source.includes('>{t("Notes")}<'));
});

test("cashier and onboarding copy uses familiar Pakistani business language", () => {
  const ui = { ...legacyCopy, ...workspaceCopy };
  for (const [en, expected] of Object.entries({
    "Invoices":"Pichlay bills", "Customer":"Customer", "Add customer":"Customer add karein",
    "Quantity":"Quantity", "Cash":"Cash", "Stock":"Stock", "Payment":"Payment",
    "Cancel":"Cancel karein", "Customer dues":"Customers se baqi paisay",
    "Create your account":"Apna account banayein", "Table":"Table",
    "No payment is taken here.":"Payment yahan nahi hogi.",
    "Print preview":"Print preview", "Business type has already been set and cannot be changed.":"Business type pehle hi set ho chuki hai. Ab nahi badal sakte."
  })) assert.equal(ui[en], expected, en);
  for (const [en, ur] of Object.entries({...ui,...reportCopy})) {
    assert.doesNotMatch(ur, /\b(gahak|miqdaar|mansookh|musawadda|adaigi|naqad|dastiyab|mehfooz|farokht|raqam|tasdeeq|rawangi|muntaqili|ibtidai|riayat|guftagu)\b/i, en);
  }
});
