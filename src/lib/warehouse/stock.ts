import { createHash } from "crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { DeskError, FLOOR, kinds, movementPlan } from "./rules";
const tenant = z.string().trim().min(1).max(100);
const label = z.string().trim().min(1).max(48).transform(s=>s.replace(/\s+/g," "));
const loc = tenant.default(FLOOR);
const move = z.object({
  kind:z.enum(kinds), productId:tenant, quantity:z.number().int().min(0).max(10000000),
  from:loc, to:loc, requestId:z.string().uuid(), note:z.string().trim().max(180).default(""),
  expectedSourceQty:z.number().int().min(0).optional()
}).strict();
export const payload = z.union([z.object({kind:z.literal("LOCATION"),name:label}).strict(),move]);
const productSelect = {id:true, name:true, unit:true, sku:true, barcode:true, stockQty:true, salePrice:true,taxRate:true,discountRate:true, packSize:true, packUnit:true, warehouseBalances:{select:{locationId:true,quantity:true},where:{quantity:{gt:0}}}} satisfies Prisma.ProductSelect;
const slipSelect = {id:true,kind:true,quantity:true,fromName:true,toName:true,beforeTotal:true,afterTotal:true,createdAt:true,product:{select:{name:true,unit:true,sku:true}}} satisfies Prisma.WarehouseMoveSelect;
export function friendlyError(error:unknown) {return error instanceof DeskError?{error:error.message,status:error.status}:null;}
export async function deskProducts(tx: Prisma.TransactionClient, shopId:string,q:string) {
  const where:Prisma.ProductWhereInput={shopId,status:"ACTIVE"};
  if(q) where.OR=[{name:{contains:q,mode:"insensitive"}},{sku:{contains:q,mode:"insensitive"}},{barcode:{contains:q,mode:"insensitive"}}];
  const products=await tx.product.findMany({where,select:productSelect,take:40,orderBy:[{name:"asc"},{id:"asc"}]});
  if(q) {
    const exact=await tx.product.findFirst({where:{shopId,status:"ACTIVE",OR:[{sku:q},{barcode:q}]},select:productSelect});
    if(exact && !products.some(p=>p.id===exact.id)) products.unshift(exact);
  }
  return products.map(({warehouseBalances,salePrice,taxRate,discountRate,...p})=>({...p,salePrice:Number(salePrice),taxRate:Number(taxRate),discountRate:Number(discountRate),balances:Object.fromEntries(warehouseBalances.map(b=>[b.locationId,b.quantity]))}));
}
export async function snapshot(shopId:string,q:string) {
  return prisma.$transaction(async tx=>({
    products:await deskProducts(tx,shopId,q),locations:await tx.warehouseLocation.findMany({where:{shopId},select:{id:true,name:true},orderBy:{name:"asc"}}),
    moves:await tx.warehouseMove.findMany({where:{shopId},select:slipSelect,orderBy:[{createdAt:"desc"},{id:"desc"}],take:12})
  }),{isolationLevel:"RepeatableRead"});
}
type Actor={id:string;shopId:string};
export async function applyAction(user:Actor,data:z.infer<typeof payload>) {
  const shopId=user.shopId;
  async function lockWorkspace(tx:Prisma.TransactionClient){
    const rows=await tx.$queryRaw<{id:string}[]>`SELECT s.id FROM "Shop" s JOIN "User" u ON u."shopId"=s.id WHERE s.id=${shopId} AND u.id=${user.id} AND u.status='ACTIVE' AND u.role IN ('ADMIN','MANAGER') AND s."businessType" IN ('WAREHOUSE','WHOLESALE') FOR SHARE OF s,u`;
    if(!rows.length)throw new DeskError("Workspace access changed. Refresh before recording stock.",409);
  }
  if(data.kind==="LOCATION") return prisma.$transaction(async tx=>{
    await lockWorkspace(tx);
    const nameKey=data.name.normalize("NFKC").toLowerCase();
    if(["floor","shop floor"].includes(nameKey)) throw new DeskError("Shop floor already exists.");
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${shopId+":locations"}, 0))`;
    const prior=await tx.warehouseLocation.findUnique({where:{shopId_nameKey:{shopId,nameKey}},select:{id:true,name:true}});
    if(prior) return {location:prior};
    if(await tx.warehouseLocation.count({where:{shopId}})>=100) throw new DeskError("This workspace already has 100 locations.");
    return {location:await tx.warehouseLocation.create({data:{shopId,name:data.name,nameKey},select:{id:true,name:true}})};
  });
  const {kind,productId,quantity,requestId,note,expectedSourceQty}=data;
  // Ignore unused inputs when signing so a harmless hidden form field cannot change a replay.
  const from=kind==="RECEIVE"?FLOOR:data.from, to=kind==="RECEIVE"||kind==="TRANSFER"?data.to:FLOOR;
  const signature=createHash("sha256").update(JSON.stringify([user.id,kind,productId,quantity,from,to,note,kind==="COUNT"?expectedSourceQty:null])).digest("hex");
  return prisma.$transaction(async tx=>{
    await lockWorkspace(tx);
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${shopId+":"+requestId}, 0))`;
    const prior=await tx.warehouseMove.findUnique({where:{shopId_requestId:{shopId,requestId}},select:{...slipSelect,signature:true}});
    if(prior) {if(prior.signature!==signature) throw new DeskError("That reference belongs to a different movement.",409); const {signature:_,...slip}=prior;return {slip};}
    const [p]=await tx.$queryRaw<Array<{stockQty:number}>>`SELECT "stockQty" FROM "Product" WHERE id=${productId} AND "shopId"=${shopId} AND status='ACTIVE' FOR UPDATE`;
    if(!p) throw new DeskError("Item not found.",404);
    const ids=[...new Set([from,to])].filter(id=>id!==FLOOR);
    const names=Object.fromEntries((await tx.warehouseLocation.findMany({where:{shopId,id:{in:ids}},select:{id:true,name:true}})).map(l=>[l.id,l.name]));
    if(ids.some(id=>!Object.hasOwn(names,id))) throw new DeskError("Location not found.",404);
    names[FLOOR]="Shop floor";
    const rows=await tx.warehouseBalance.findMany({where:{shopId,productId},select:{locationId:true,quantity:true}});
    const holdings:Record<string,number>=Object.fromEntries(rows.map(row=>[row.locationId,row.quantity]));
    if(kind==="COUNT"){
      const current=from===FLOOR?p.stockQty-rows.reduce((s,r)=>s+r.quantity,0):holdings[from]||0;
      if(current!==expectedSourceQty) throw new DeskError("Stock changed since this count began. Refresh and recount.",409);
    }
    const plan=movementPlan(kind,quantity,from,to,p.stockQty,holdings);
    for(const [locationId,change] of Object.entries(plan.changes)){
      await tx.warehouseBalance.upsert({where:{shopId_productId_locationId:{shopId,productId,locationId}},update:{quantity:{increment:change}},create:{shopId,productId,locationId,quantity:Math.max(0,change)}});
    }
    const fromName=kind==="RECEIVE"?null:names[from];
    const toName=kind==="RECEIVE"||kind==="TRANSFER"?names[to]:null;
    if(plan.delta!==0){
      await tx.product.update({where:{id:productId,shopId},data:{stockQty:plan.after}});
      await tx.stockMovement.create({data:{shopId,productId,userId:user.id,type:kind==="COUNT"?"CYCLE_COUNT":"ADJUSTMENT",quantity:plan.delta,beforeQty:p.stockQty,afterQty:plan.after,reference:"WH-"+requestId,notes:[kind,fromName,toName,note].filter(Boolean).join(" · ")}});
    }
    const slip=await tx.warehouseMove.create({data:{shopId,userId:user.id,productId,requestId,signature,kind,quantity,fromName,toName,beforeTotal:p.stockQty,afterTotal:plan.after,note:note||null},select:slipSelect});
    return {slip};
  });
}
