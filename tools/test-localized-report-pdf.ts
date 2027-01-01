// Exercise the real generator and read the result as a PDF reader would.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { test } from "node:test";
import { buildGeneralReportPdf } from "../src/lib/report-pdf";
import { REPORT_TYPE_VALUES, reportDescription } from "../src/lib/report-config";
import { translate } from "../src/lib/i18n/copy";
import { reportCopy } from "../src/lib/i18n/report-copy";

const requireFromHere = createRequire(process.cwd() + "/package.json");
// Import the parser itself; the package entry also opens a development fixture.
const extract = requireFromHere("pdf-parse/lib/pdf-parse.js") as
  (bytes: Buffer) => Promise<{text:string;numpages:number}>;

test("both report languages render all four pages while keeping source data and figures unchanged", async () => {
  const inputs = {
    shop: { name: "Receipt Goods", city: "Stock" }, user: { name: "Customer", role: "ADMIN" },
    generatedAt: new Date("2026-12-31T12:00:00Z"),
    snapshot: {
      invoices: [{invoiceNo:"ZZ-071",total:2480,dueAmount:80, status:"PARTIAL",customer:{name:"Invoice"}}],
      lowStock: [{sku:"SKU-011",name:"Notes",stockQty:1,reorderLevel:2}],
      charts: {categoryValue:[{name:"Suppliers",value:17}],paymentMethodMix:[{name:"CASH",value:2400}]}
    },
    reportType:"sales_report", businessReport:{sales:{ok:true,invoiceCount:1,grossSales:2480,grossProfit:370,cashReceived:2400,itemsSold:5}}
  };
  for (const lang of ["en","ur-Latn"] as const) {
    const bytes=await buildGeneralReportPdf({...inputs,copy:(text,roman)=>translate(lang,text,roman)});
    const report=await extract(Buffer.from(bytes));
    assert.equal(report.numpages,4);
    for(const literal of ["Receipt Goods","Stock","Customer","Invoice","Notes","Suppliers","ZZ-071","SKU-011","PKR 2,480","PKR 80"]) assert.ok(report.text.includes(literal),literal);
    const romans=["Bikri ki PDF report","Hisaab ek nazar mein","Raqam ki aamad aur kharch","Kam stock wala samaan","Taaza record","Naqad","Safha 4","Kuch ada hua"];
    const english=["Sales PDF Report","Executive reading","Financial movement","Low stock watchlist","Recent Records","CASH","Page 4","PARTIAL"];
    for(const term of (lang==="en"?english:romans)) assert.ok(report.text.includes(term),term);
    for(const term of (lang==="en"?romans:english)) assert.ok(!report.text.includes(term),term);
  }
});

test("all report kinds have localized summaries",()=>{
  for (const kind of REPORT_TYPE_VALUES) assert.ok(Object.hasOwn(reportCopy,reportDescription(kind)), kind);
});
