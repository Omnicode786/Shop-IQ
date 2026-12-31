// Local, fixture-only print regression. No authentication, production DB, devices or print queue.
// Run: node tools/check-print-browser.mjs   (optionally CHROME_PATH and PRINT_TEST_ARTIFACTS)
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile,mkdir} from "node:fs/promises";
import {existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname,resolve,basename} from "node:path";
import {fileURLToPath} from "node:url";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {createRequire} from "node:module";
import {setTimeout as delay} from "node:timers/promises";
import {PDFDocument} from "pdf-lib";
const require=createRequire(import.meta.url);
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const esbuild=createRequire(require.resolve("tsx/package.json"))("esbuild");
const chrome=[process.env.CHROME_PATH,process.env.PROGRAMFILES&&join(process.env.PROGRAMFILES,"Google","Chrome","Application","chrome.exe"),"/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&existsSync(p));
assert.ok(chrome,"Set CHROME_PATH to an installed Chromium executable");
const temp=await mkdtemp(join(tmpdir(),"shopiq-print-check-"));const profile=join(temp,"profile");
const fixtures={
  invoice:{kind:"invoice",shop:"Demo Kiryana",address:"Karachi",title:"Sales receipt",number:"INV-DEMO-001",date:"02 Jan 2027, 04:55",status:"Paid",meta:[["Customer","Test customer"]],lines:[{name:"Tea bags",qty:"2",price:"PKR 175",amount:"PKR 350"}],totals:[{label:"Total",value:"PKR 350",emphasis:true},{label:"Paid",value:"PKR 350"},{label:"Balance",value:"PKR 0"}]},
  kitchen:{kind:"kitchen",shop:"Demo Dining",title:"Kitchen ticket",number:"DEMO42",status:"Queued",meta:[["Table","T04"]],lines:[{name:"Daal",detail:"Extra raita",qty:"2"}]},
  movement:{kind:"movement",shop:"Demo Godown",title:"Transfer slip",number:"MOV-4",meta:[["From","Floor"],["To","North"]],lines:[{name:"Rice",detail:"RICE-01",qty:"2 sacks"}],totals:[{label:"Stock after",value:"10",emphasis:true}]},
  label:{kind:"label",shop:"Demo Kiryana",title:"Tea bags",number:"TEA-01",barcode:"0019452800123",meta:[["Price","PKR 175"],["Unit","box"]],lines:[]}
};
fixtures.long={...fixtures.invoice,lines:Array.from({length:90},(_,i)=>({name:"Bag "+(i+1),qty:"1",amount:"PKR 10"}))};
const app='import React from "react";import {createRoot} from "react-dom/client";import {PrintPreview} from "./src/components/printing/print-preview";import {encodeLabel} from "./src/lib/printing/barcode";const doc=window.demo;createRoot(document.querySelector("#root")).render(React.createElement(PrintPreview,{doc,barcode:encodeLabel(doc.barcode)}));';
const b=await esbuild.build({stdin:{contents:app,resolveDir:root,sourcefile:"fixture.tsx",loader:"tsx"},bundle:true,write:false,outdir:"out",jsx:"automatic",minify:true,define:{"process.env.NODE_ENV":'"production"'}});
const js=b.outputFiles.find(f=>f.path.endsWith(".js")).contents;const css=b.outputFiles.find(f=>f.path.endsWith(".css")).contents;
const server=createServer((req,res)=>{const name=req.url?.split("?")[0]?.slice(1);
 if(name==="app.js"||name==="app.css"){res.setHeader("Content-Type",name.endsWith(".js")?"application/javascript":"text/css");res.end(name.endsWith(".js")?js:css);return;}
 const fixture=fixtures[name];if(!fixture){res.statusCode=404;res.end();return;}
 res.setHeader("Content-Type","text/html");res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script>window.demo='+JSON.stringify(fixture)+';window.print=()=>{window.printIntent=true}</script><script src="/app.js"></script>');});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
const proc=spawn(chrome,["--headless=new","--disable-gpu","--disable-extensions","--no-first-run","--no-default-browser-check","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
let socket;
try{
  let port=0;for(let n=0;n<160&&!port;n++){try{port=parseInt((await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0],10)}catch{await delay(100)}}
  assert.ok(port,"Chrome CDP port unavailable");
  const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();socket=new WebSocket(pages.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((yes,no)=>{socket.onopen=yes;socket.onerror=no});const pending=new Map();let serial=0;
  socket.onmessage=e=>{const x=JSON.parse(e.data);if(x.method==="Runtime.exceptionThrown") console.error(x.params.exceptionDetails.exception?.description || x.params.exceptionDetails.text);if(pending.has(x.id)){const [yes,no]=pending.get(x.id);pending.delete(x.id);if(x.error)no(Error(x.error.message));else yes(x.result)}};
  function command(method,params={}){const id=++serial;const p=new Promise((yes,no)=>pending.set(id,[yes,no]));socket.send(JSON.stringify({id,method,params}));return p}
  async function ev(expression){const r=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
  async function waitFor(expr){for(let n=0;n<140;n++){try{if(await ev("Boolean("+expr+")"))return}catch{}await delay(50)}throw Error("Timed out: "+expr+" "+await ev("JSON.stringify({href:location.href,ready:document.readyState,body:document.body?.innerText.slice(0,240),scripts:[...document.scripts].map(s=>s.src)})"))}
  async function nav(f){await command("Page.navigate",{url:origin+"/"+f});await waitFor('location.pathname==='+JSON.stringify("/"+f)+'&&document.querySelector(".iqp-controls button")');await ev("document.fonts.ready.then(()=>true)")}
  async function setPaper(p){await ev('document.querySelector("select").value='+JSON.stringify(p)+';document.querySelector("select").dispatchEvent(new Event("change",{bubbles:true}));');await waitFor('document.querySelector("main").dataset.paper==='+JSON.stringify(p))}
  async function pdf(key,expectedWidth){await waitFor('document.querySelector("main style").textContent.includes('+JSON.stringify(expectedWidth===210?"A4":expectedWidth+"mm")+')');const raw=await command("Page.printToPDF",{preferCSSPageSize:true,displayHeaderFooter:false,printBackground:true});const data=Buffer.from(raw.data,"base64");const doc=await PDFDocument.load(data);const width=doc.getPages()[0].getSize().width*25.4/72;assert.ok(Math.abs(width-expectedWidth)<1,key+" width "+width);if(process.env.PRINT_TEST_ARTIFACTS){await mkdir(process.env.PRINT_TEST_ARTIFACTS,{recursive:true});await writeFile(join(process.env.PRINT_TEST_ARTIFACTS,key+".pdf"),data)}return doc.getPageCount()}
  await command("Runtime.enable");await command("Page.enable");await nav("invoice");await setPaper("58");assert.equal(await pdf("receipt58",58),1);await ev('document.querySelector("button").click()');assert.equal(await ev("window.printIntent"),true);
  await nav("kitchen");assert.equal(await pdf("kitchen80",80),1);assert.equal(await ev('document.querySelector(".iqp-sheet").textContent.includes("PKR")'),false);assert.ok(await ev('document.querySelector(".iqp-sheet").textContent.includes("Extra raita")'));
  await nav("movement");assert.equal(await pdf("warehouseA4",210),1);
  await nav("label");await setPaper("58");assert.equal(await ev('document.querySelector("button").disabled'),false);assert.equal(await pdf("barcode58",58),1);
  await ev('Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(document.querySelector("input"),"3");document.querySelector("input").dispatchEvent(new Event("input",{bubbles:true}))');await waitFor('document.querySelectorAll(".iqp-label").length===3');assert.equal(await pdf("labels58x3",58),3);
  await setPaper("A4");assert.equal(await pdf("labelsA4x3",210),1);
  await nav("long");assert.ok(await pdf("long80",80)>1);
  await command("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});await nav("invoice");assert.equal(await ev("document.documentElement.scrollWidth <= 390"),true);
  console.log("PASS: receipt 58mm, kitchen 80mm, warehouse A4, label 58mm, 3 labels on rolls / A4, multi-page receipt, mobile viewport, deliberate browser print action");
} finally {
  socket?.close();proc.kill();server.close();
  if(dirname(temp)===tmpdir()&&basename(temp).startsWith("shopiq-print-check-")) await rm(temp,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});
}
