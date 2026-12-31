import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { automaticPurchasePaymentReference,syncAutomaticPurchasePayment } from "@/lib/supplier-payment-workflow";
import {z} from "zod";
import {randomUUID} from "node:crypto";
import {DeskError} from "./rules";
const id=z.string().trim().min(1).max(120), cash=z.coerce.number().finite().min(0).max(9999999999);
const note=z.string().trim().max(600).nullish();
const status=z.enum(["ORDERED","RECEIVED","PARTIAL"]);
const qty=z.coerce.number().int().min(0).max(10000000);
export const purchaseIn=z.object({supplierId:id,purchaseNo:z.string().trim().max(80).optional(),purchaseDate:z.coerce.date().optional(),notes:note,status:status.default("RECEIVED"),paidAmount:cash.default(0),items:z.array(z.object({productId:id,quantity:qty.min(1),unitCost:cash.positive(),receivedQuantity:qty.optional()})).min(1).max(100)});
export const purchaseEdit=z.object({supplierId:id.nullish(),purchaseDate:z.coerce.date().optional(),notes:note,total:cash.optional(),paidAmount:cash.optional(),status:z.enum(["ORDERED","PARTIAL","RECEIVED","CANCELLED"]).optional(),receivedTotals:z.array(z.object({productId:id,quantity:qty})).min(1).max(100).optional()});
type Tx=Prisma.TransactionClient;
type Actor={shopId:string;id:string};
type Line={productId:string;quantity:number;unitCost:unknown;total:unknown};
type Stock={id:string;name:string;stockQty:number;costPrice:unknown};
const include={supplier:true,items:{include:{product:true}}} as const;
const round=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
function aggregate(items:Line[]){
 const lines=new Map<string,{qty:number,value:number}>();
 for(const l of items){const old=lines.get(l.productId)||{qty:0,value:0};old.qty+=l.quantity;old.value=round(old.value+Number(l.total));lines.set(l.productId,old);}
 return lines;
}
async function lockProducts(tx:Tx,shopId:string,ids:string[]){
 if(!ids.length)return new Map<string,Stock>();
 const products=await tx.$queryRaw<Stock[]>`SELECT id,name,"stockQty","costPrice" FROM "Product" WHERE "shopId"=${shopId} AND id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
 if(products.length!==ids.length)throw new DeskError("A selected item was not found in this shop.",404);
 return new Map(products.map(p=>[p.id,p]));
}
async function posted(tx:Tx,shopId:string,no:string){
 const rows=await tx.stockMovement.groupBy({by:["productId"],where:{shopId,reference:no,type:"PURCHASE"},_sum:{quantity:true}});
 return new Map(rows.map(r=>[r.productId,r._sum.quantity||0]));
}
function future(current:Map<string,number>,ordered:ReturnType<typeof aggregate>,target:"ORDERED"|"PARTIAL"|"RECEIVED",explicit?:{productId:string;quantity:number}[]){
 const next=new Map(current);
 for(const [item,v] of current)if(!ordered.has(item)||v<0||v>ordered.get(item)!.qty)throw new DeskError("This old order's receipt ledger needs review before changing it.",409);
 if(target==="ORDERED"){
   if([...current.values()].some(v=>v>0))throw new DeskError("Received goods cannot be moved back to ordered.",409);
   if(explicit?.some(r=>r.quantity>0))throw new DeskError("Ordered goods have not arrived yet.");
 }else if(target==="RECEIVED"){
   if(explicit?.some(r=>r.quantity!==ordered.get(r.productId)?.qty))throw new DeskError("Use partial delivery for less than the full order.");
   ordered.forEach((l,p)=>next.set(p,l.qty));
 }else{
   if(!explicit?.length)throw new DeskError("For a part delivery, enter the total units actually received for each delivered item. Do not mark a full order as received.");
   if(new Set(explicit.map(x=>x.productId)).size!==explicit.length)throw new DeskError("Enter one received total per item.");
   for(const l of explicit){const item=ordered.get(l.productId);if(!item||l.quantity<(current.get(l.productId)||0)||l.quantity>item.qty)throw new DeskError("Received quantity must be between the previous count and the ordered quantity.",409);next.set(l.productId,l.quantity);}
   if(![...next.values()].some(v=>v>0))throw new DeskError("No units have arrived. Leave this as Ordered.");
   if([...ordered].every(([p,l])=>next.get(p)===l.qty))throw new DeskError("All units have arrived. Choose Received.");
 }
 return next;
}
function recognized(ordered:ReturnType<typeof aggregate>,received:Map<string,number>,total:number){
 const orderedCost=[...ordered.values()].reduce((s,v)=>s+v.value,0);
 const arrivals=[...ordered].reduce((s,[key,v])=>s+v.value*(received.get(key)||0)/v.qty,0);
 return orderedCost>0?round(total*arrivals/orderedCost):0;
}
async function postStock(tx:Tx,user:Actor,no:string,items:ReturnType<typeof aggregate>,products:Map<string,Stock>,previous:Map<string,number>,target:Map<string,number>){
 for(const [id,item] of items){
   const delta=(target.get(id)||0)-(previous.get(id)||0);if(!delta)continue;
   const p=products.get(id)!,before=p.stockQty,after=before+delta,unitCost=item.value/item.qty;
   if(after<0||after>2147483647)throw new DeskError("Not enough available stock or stock limit exceeded for "+p.name+".",409);
   if(delta<0){const allocations=await tx.warehouseBalance.aggregate({where:{productId:id,shopId:user.shopId},_sum:{quantity:true}});if(after<(allocations._sum.quantity||0))throw new DeskError("Transfer "+p.name+" to the shop floor before returning these units.",409);}
   const cost=after>0?Math.max(0,round((before*Number(p.costPrice)+delta*unitCost)/after)):Number(p.costPrice);
   await tx.product.update({where:{id,shopId:user.shopId},data:{stockQty:after,costPrice:cost,...(delta>0?{latestPurchaseCost:round(unitCost)}:{})}});
   await tx.stockMovement.create({data:{shopId:user.shopId,productId:id,userId:user.id,type:delta>0?"PURCHASE":"RETURN_OUT",quantity:delta,beforeQty:before,afterQty:after,reference:no,notes:delta>0?"Purchase received":"Purchase cancellation stock reversal"}});
 }
}
async function checkSupplier(tx:Tx,shopId:string,supplierId:string){
 if(!await tx.supplier.findFirst({where:{id:supplierId,shopId,status:"ACTIVE"},select:{id:true}}))throw new DeskError("Supplier not found in this shop.",404);
}
export async function createIntake(user:Actor,d:z.infer<typeof purchaseIn>){
 if(new Set(d.items.map(i=>i.productId)).size!==d.items.length)throw new DeskError("Combine each product into a single order line.");
 const items=d.items.map(i=>({productId:i.productId,quantity:i.quantity,unitCost:i.unitCost,total:round(i.quantity*i.unitCost)}));
 const ordered=aggregate(items),net=round(items.reduce((s,i)=>s+i.total,0));
 if(net>9999999999.99||net<=0)throw new DeskError("Invalid purchase total.");
 const next=future(new Map(),ordered,d.status,d.items.filter(i=>i.receivedQuantity!==undefined).map(i=>({productId:i.productId,quantity:i.receivedQuantity!})));
 const accrued=recognized(ordered,next,net),paid=round(d.paidAmount);
 if(paid>accrued)throw new DeskError("Only received goods can be paid here. Do not enter an advance as a receipt.");
 const due=round(accrued-paid);
 return prisma.$transaction(async tx=>{
   await checkSupplier(tx,user.shopId,d.supplierId);const products=await lockProducts(tx,user.shopId,[...ordered.keys()]);
   const pur=await tx.purchase.create({data:{shopId:user.shopId,supplierId:d.supplierId,createdById:user.id,purchaseNo:d.purchaseNo||"PUR-"+randomUUID(),total:net,subtotal:net,paidAmount:paid,dueAmount:due,status:d.status,purchaseDate:d.purchaseDate,notes:d.notes,items:{create:items}},include});
   await postStock(tx,user,pur.purchaseNo,ordered,products,new Map(),next);
   if(due)await tx.supplier.update({where:{id:d.supplierId,shopId:user.shopId},data:{balance:{increment:due}}});
   if(paid)await syncAutomaticPurchasePayment(tx,{shopId:user.shopId,purchase:{...pur,total:accrued},amount:paid,purchasePaidAmount:paid,method:"CASH",createdById:user.id});
   await tx.activityLog.create({data:{shopId:user.shopId,userId:user.id,type:"PURCHASE_CREATED",title:"Purchase "+pur.purchaseNo,details:d.status}});
   return pur;
 });
}
export async function editIntake(user:Actor,purchaseId:string,d:z.infer<typeof purchaseEdit>){
 return prisma.$transaction(async tx=>{
  const lock=await tx.$queryRaw<{id:string}[]>`SELECT id FROM "Purchase" WHERE id=${purchaseId} AND "shopId"=${user.shopId} FOR UPDATE`;
  if(!lock.length)throw new DeskError("Purchase not found.",404);
  const p=await tx.purchase.findUniqueOrThrow({where:{id:purchaseId},include:{...include,payments:true}});
  if(p.status==="CANCELLED"){if(d.status==="CANCELLED")return p;throw new DeskError("Cancelled orders cannot be changed.",409);}
  if(!["RECEIVED","PARTIAL","ORDERED"].includes(p.status))throw new DeskError("Use the payment register for this historical record.",409);
  const ordered=aggregate(p.items),products=await lockProducts(tx,user.shopId,[...ordered.keys()]),prior=await posted(tx,user.shopId,p.purchaseNo);
  // A historical received row without line-level evidence cannot safely be reversed.
  // Never invent a stock movement to make a legacy record look balanced.
  if((p.status==="RECEIVED"||p.status==="PARTIAL") && !prior.size && ordered.size)throw new DeskError("This historical receipt has no stock ledger. Reconcile it before editing.",409);
  const active=p.payments.filter(v=>v.status==="ACTIVE"),manual=active.filter(v=>v.reference!==automaticPurchasePaymentReference(p.purchaseNo)&&!v.notes?.includes("AUTO_PURCHASE_PAYMENT"));
  if(d.status==="CANCELLED"){
    if(Number(p.paidAmount)>0||active.length)throw new DeskError("Reverse supplier payments before cancelling this purchase.",409);
    for(const [id,n] of prior)if(!ordered.has(id)||n<0||n>ordered.get(id)!.qty)throw new DeskError("Previous receipt quantities require review.",409);
    await postStock(tx,user,p.purchaseNo,ordered,products,prior,new Map());
    if(p.supplierId&&Number(p.dueAmount)>0)await tx.supplier.update({where:{id:p.supplierId,shopId:user.shopId},data:{balance:{decrement:p.dueAmount}}});
    const pur=await tx.purchase.update({where:{id:p.id},data:{status:"CANCELLED",dueAmount:0,paidAmount:0},include});
    await tx.activityLog.create({data:{shopId:user.shopId,userId:user.id,type:"PURCHASE_CANCELLED",title:"Purchase cancelled: "+p.purchaseNo}});
    return pur;
  }
  const supplierId=d.supplierId===undefined?p.supplierId:d.supplierId;if(!supplierId)throw new DeskError("A supplier is required.");
  if(supplierId!==p.supplierId){if(active.length)throw new DeskError("Cannot change supplier when payments exist.");await checkSupplier(tx,user.shopId,supplierId);}
  const total=round(d.total??Number(p.total)),nextStatus=d.status??p.status as "ORDERED"|"PARTIAL"|"RECEIVED";
  // With no status transition preserve known receipt quantities. Legacy ORDERED with
  // posted movements keeps them; switching to RECEIVED posts only missing items.
  const shouldPost=!!d.receivedTotals||!!(d.status&&d.status!==p.status)||d.status==="RECEIVED";
  const next=shouldPost?future(prior,ordered,nextStatus,d.receivedTotals):prior;
  const accrued=recognized(ordered,next,total),paid=round(d.paidAmount??Number(p.paidAmount)),manualAmount=round(manual.reduce((s,v)=>s+Number(v.amount),0));
  if(paid>accrued||paid<manualAmount)throw new DeskError("Payments must match goods actually received and cannot be below recorded supplier payments.",409);
  const due=round(accrued-paid);
  await postStock(tx,user,p.purchaseNo,ordered,products,prior,next);
  if(supplierId===p.supplierId){const delta=round(due-Number(p.dueAmount));if(delta)await tx.supplier.update({where:{id:supplierId,shopId:user.shopId},data:{balance:{increment:delta}}});}
  else{if(p.supplierId&&Number(p.dueAmount))await tx.supplier.update({where:{id:p.supplierId,shopId:user.shopId},data:{balance:{decrement:p.dueAmount}}});if(due)await tx.supplier.update({where:{id:supplierId,shopId:user.shopId},data:{balance:{increment:due}}});}
  const updated=await tx.purchase.update({where:{id:p.id},data:{supplierId,status:nextStatus,subtotal:total,total,paidAmount:paid,dueAmount:due,notes:d.notes,purchaseDate:d.purchaseDate},include});
  if(d.paidAmount!==undefined||supplierId!==p.supplierId)await syncAutomaticPurchasePayment(tx,{shopId:user.shopId,purchase:{...updated,total:accrued},amount:round(paid-manualAmount),purchasePaidAmount:paid,method:"CASH",createdById:user.id});
  await tx.activityLog.create({data:{shopId:user.shopId,userId:user.id,type:"PURCHASE_UPDATED",title:"Purchase updated: "+p.purchaseNo,details:nextStatus}});
  return updated;
 });
}
