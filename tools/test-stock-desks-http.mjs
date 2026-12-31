// Opt-in only. Creates two disposable shops on a loopback QA server (not production).
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
const origin=new URL(process.env.SHOPIQ_QA_ORIGIN||"http://127.0.0.1:4326");
if(process.env.SHOPIQ_QA_DISPOSABLE!=="YES"||origin.protocol!=="http:"||!["localhost","127.0.0.1"].includes(origin.hostname)) throw Error("Requires verified disposable DB and loopback HTTP server.");
const run=randomUUID(),password="test!"+randomUUID();let n=0;
async function request(cookie,path,method="GET",body,expect=200){
 const url=new URL(path,origin);if(url.origin!==origin.origin)throw Error("External test target refused");
 const res=await fetch(url,{method,redirect:"manual",headers:{...(cookie?{cookie}:{}),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
 const ct=res.headers.get("content-type")||"",out=ct.includes("json")?await res.json():await res.text();
 assert.ok([].concat(expect).includes(res.status),method+" "+path+" = "+res.status+" "+String(typeof out==="string"?out.slice(0,70):out?.error||""));n++;return {res,out};
}
async function signup(label,type){
 const {res}=await request(null,"/api/auth/signup","POST",{shopName:"Stock QA "+label,name:"QA owner",email:label+"-"+run+"@example.invalid",password});
 const c=res.headers.getSetCookie().map(h=>h.split(";")[0]).join("; ");assert(c);
 await request(c,"/api/workspace","PATCH",{businessType:type});return c;
}
async function body(c,url,method="GET",p,expected=200){return (await request(c,url,method,p,expected)).out;}
const a=await signup("warehouse","WHOLESALE"),b=await signup("retail","KIRYANA");
const makeItem=(name)=>({name,sku:name.replace(/ /g,""),barcode:"WH-"+name.replace(/ /g,""),unit:"pcs",salePrice:100,discountRate:5,taxRate:10,costPrice:45,stockQty:5});
const item=(await body(a,"/api/products","POST",makeItem("Soap A"))).product;
const alien=(await body(b,"/api/products","POST",makeItem("Soap B"))).product;
await body(null,"/api/counter","GET",null,[401,307]);await body(b,"/api/warehouse","GET",null,403);
const rack=(await body(a,"/api/warehouse","POST",{kind:"LOCATION",name:"Rack A"})).location;
const rackAgain=(await body(a,"/api/warehouse","POST",{kind:"LOCATION",name:"rack   A"})).location;assert.equal(rack.id,rackAgain.id);
const ticket=(kind,quantity,from="floor",to="floor",over={})=>({kind,quantity,from,to,requestId:randomUUID(),productId:item.id,...over});
const move=(p,status=200)=>body(a,"/api/warehouse","POST",p,status);
const receipt=ticket("RECEIVE",12,"floor",rack.id,{note:"Carton received"});
const [one,two]=await Promise.all([move(receipt),move(receipt)]);assert.equal(one.slip.id,two.slip.id);assert.equal(one.slip.afterTotal,17);
await move({...receipt,quantity:13},409);await move(ticket("TRANSFER",2,rack.id,"floor"));await move(ticket("DISPATCH",11,rack.id),409);
await move(ticket("COUNT",0,rack.id,"floor",{expectedSourceQty:11}),409);
await move(ticket("RECEIVE",1,"floor","missing-location"),404);await move(ticket("RECEIVE",1,"floor",rack.id,{productId:alien.id}),404);
await body(b,"/api/counter","POST",{requestId:randomUUID(),lines:[{productId:item.id,quantity:1,expectedPaisa:10450}]},409);
const guest=(await body(a,"/api/customers","POST",{name:"Test Customer",phone:"000"+run.replace(/\D/g,"").slice(0,8)})).customer;
const sale={requestId:randomUUID(),customerId:guest.id,lines:[{productId:item.id,quantity:4,expectedPaisa:10450}]};
const sales=(v,status=200)=>body(a,"/api/counter","POST",v,status);
await sales({...sale,requestId:randomUUID(),lines:[{...sale.lines[0],quantity:8}]},409);
await sales({...sale,requestId:randomUUID(),lines:[{...sale.lines[0],expectedPaisa:10000}]},409);
const [first,again]=await Promise.all([sales(sale),sales(sale)]);assert.equal(first.receipt.id,again.receipt.id);assert.equal(first.receipt.total,418);
await sales({...sale,lines:[{...sale.lines[0],quantity:1}]},409);
const beforeCount=await body(a,"/api/warehouse?q=Soap");const now=beforeCount.products.find(p=>p.id===item.id);assert.equal(now.stockQty,13);assert.equal(now.balances[rack.id],10);
const counted=await move(ticket("COUNT",8,rack.id,"floor",{expectedSourceQty:10}));assert.equal(counted.slip.afterTotal,11);
await move(ticket("DISPATCH",2,rack.id));const after=await body(a,"/api/warehouse?q=WH-SoapA");
assert.equal(after.products[0].id,item.id);assert.equal(after.products[0].stockQty,9);assert.equal(after.products[0].balances[rack.id],6);assert.equal(after.moves.length,4);
const seen=(await body(a,"/api/invoices")).invoices.filter(x=>x.id===first.receipt.id);assert.equal(seen.length,1);assert.equal(seen[0].customer.id,guest.id);
const wrong=await body(b,"/api/counter/customers?q=Test");assert.equal(wrong.customers.length,0);
const se="staff-"+run+"@example.invalid";await body(a,"/api/staff","POST",{name:"Clerk",email:se,password,role:"STAFF"});
const {res}=await request(null,"/api/auth/login","POST",{email:se,password});const staff=res.headers.getSetCookie().map(h=>h.split(";")[0]).join("; ");
await body(staff,"/api/warehouse");await body(staff,"/api/warehouse","POST",ticket("RECEIVE",1),403);
const s=await body(staff,"/staff/warehouse");assert.match(s,/Stock on hand/);
const page=await body(a,"/admin/counter");assert.match(page,/Quick counter/);
const slipPage=await body(a,"/print/movement/"+one.slip.id);assert.match(slipPage,/Carton received|Soap A/);
console.log("PASS "+n+" HTTP responses; two isolated shops, cashier controls, price/stock/cash and concurrent retries, printable slip.");
