// Black-box receipt lifecycle. Set SHOPIQ_QA_DISPOSABLE=YES on a verified disposable,
// loopback Next + PostgreSQL instance. Optional legacy fixture uses only the QA DB file specified.
import assert from "node:assert/strict";import {randomUUID} from "node:crypto";import {readFile} from "node:fs/promises";import {createRequire} from "node:module";
const origin=new URL(process.env.SHOPIQ_QA_ORIGIN||"http://127.0.0.1:4326");
if(process.env.SHOPIQ_QA_DISPOSABLE!=="YES"||origin.protocol!=="http:"||!["127.0.0.1","localhost"].includes(origin.hostname))throw Error("Disposable local QA only.");
const run=randomUUID();let cookie="",n=0;
async function req(path,method="GET",data,expect=200){const r=await fetch(new URL(path,origin),{method,redirect:"manual",body:data?JSON.stringify(data):undefined,headers:{...(data?{"Content-Type":"application/json"}:{}),...(cookie?{cookie}:{})}});
 const d=await r.json();assert.ok([].concat(expect).includes(r.status),method+" "+path+" "+r.status+" "+(d.error||""));n++;if(r.headers.getSetCookie().length)cookie=r.headers.getSetCookie().map(h=>h.split(";")[0]).join("; ");return d;}
await req("/api/auth/signup","POST",{name:"QA owner",shopName:"Receipt QA",email:run+"@example.invalid",password:randomUUID()});
await req("/api/workspace","PATCH",{businessType:"WHOLESALE"});
const supplier=(await req("/api/suppliers","POST",{name:"QA Foods"})).supplier;
const item=(await req("/api/products","POST",{name:"Cooking oil",sku:"OIL-1",salePrice:120,costPrice:99,stockQty:5})).product;
const stock=async()=>{const {products}=await req("/api/products");return products.find(p=>p.id===item.id).stockQty;};
const balance=async()=>Number((await req("/api/suppliers")).suppliers.find(s=>s.id===supplier.id).balance);
const purchase=(status,more={})=>({supplierId:supplier.id,status,items:[{productId:item.id,quantity:10,unitCost:100}],...more});
await req("/api/purchases","POST",purchase("ORDERED",{paidAmount:50}),400);await req("/api/purchases","POST",purchase("PARTIAL"),400);
const order=(await req("/api/purchases","POST",purchase("ORDERED"))).purchase;assert.equal(Number(order.dueAmount),0);assert.equal(await stock(),5);assert.equal(await balance(),0);
await req("/api/purchases/"+order.id,"DELETE");assert.equal(await stock(),5);assert.equal(await balance(),0);
const second=(await req("/api/purchases","POST",purchase("ORDERED"))).purchase;
const receipt=async(id,status,lines,more={})=>(await req("/api/purchases/"+id,"PATCH",{status,receivedTotals:lines,...more})).purchase;
const counts=[{productId:item.id,quantity:4}];
const [one,two]=await Promise.all([receipt(second.id,"PARTIAL",counts),receipt(second.id,"PARTIAL",counts)]);
assert.equal(Number(one.dueAmount),400);assert.equal(Number(two.dueAmount),400);assert.equal(await stock(),9);assert.equal(await balance(),400);
await req("/api/payments","POST",{direction:"SUPPLIER_OUT",method:"CASH",supplierId:supplier.id,purchaseId:second.id,amount:100,reference:"DEL-"+run});
const after=(await req("/api/purchases")).purchases.find(v=>v.id===second.id);assert.equal(Number(after.dueAmount),300);assert.equal(await balance(),300);
const completed=await Promise.all([receipt(second.id,"RECEIVED"),receipt(second.id,"RECEIVED")]);assert.equal(Number(completed[0].dueAmount),900);assert.equal(await stock(),15);assert.equal(await balance(),900);
const legacy=(await req("/api/purchases","POST",purchase("RECEIVED"))).purchase;assert.equal(await stock(),25);
let legacyVerified=false;
if(process.env.SHOPIQ_QA_LOCAL_CONFIG){
 const conf=JSON.parse((await readFile(process.env.SHOPIQ_QA_LOCAL_CONFIG,"utf8")).replace(/^\uFEFF/,""));const url=new URL(conf.DATABASE_URL);
 if(!["localhost","127.0.0.1"].includes(url.hostname)||!/qa|test/i.test(url.pathname))throw Error("Explicit disposable DB required for legacy fixture.");
 const load=createRequire(import.meta.url),{Client}=load(load.resolve("pg",{paths:[process.env.SHOPIQ_PLAYWRIGHT_DIR||process.cwd()]}));const pg=new Client({connectionString:url.href});await pg.connect();
 try{const f=await pg.query('UPDATE "Purchase" SET status=\'ORDERED\' WHERE id=$1 AND "shopId"=$2 RETURNING id',[legacy.id,item.shopId]);assert.equal(f.rowCount,1);}finally{await pg.end();}
 const replayed=await receipt(legacy.id,"RECEIVED");assert.equal(replayed.status,"RECEIVED");assert.equal(await stock(),25);legacyVerified=true;
}
await req("/api/purchases/"+legacy.id,"DELETE");assert.equal(await stock(),15);assert.equal(await balance(),900);
const partial=(await req("/api/purchases","POST",purchase("PARTIAL",{items:[{productId:item.id,quantity:10,receivedQuantity:3,unitCost:100}]}))).purchase;assert.equal(Number(partial.dueAmount),300);assert.equal(await stock(),18);
await req("/api/purchases/"+partial.id,"DELETE");assert.equal(await stock(),15);assert.equal(await balance(),900);
console.log("PASS "+n+" HTTP responses: ordered, explicit partial, manual payable, concurrent full receipt, cancellation; legacy posted order tested="+legacyVerified);
