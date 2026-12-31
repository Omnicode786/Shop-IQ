import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { lockActiveProductsForSale, decrementStockForSale } from "@/lib/invoice-stock";
import { syncAutomaticInvoicePayment } from "@/lib/payment-workflow";
import { DeskError } from "./rules";
import { quoteUnit } from "./quote";
export const cashSale=z.object({requestId:z.string().uuid(),customerId:z.string().min(1).max(100).optional(),lines:z.array(z.object({productId:z.string().min(1).max(100),quantity:z.number().int().min(1).max(100000),expectedPaisa:z.number().int().nonnegative().max(999999999999)}).strict()).min(1).max(80)}).strict();
const summary=(r:{id:string;invoiceNo:string;receiptNo:string|null;total:unknown;status:string})=>({id:r.id,invoiceNo:r.invoiceNo,receiptNo:r.receiptNo,total:Number(r.total),status:r.status});
export async function chargeCash(user:{id:string;shopId:string},data:z.infer<typeof cashSale>){
  const ids=data.lines.map(l=>l.productId);
  if(new Set(ids).size!==ids.length) throw new DeskError("Each product must appear only once.");
  const invoiceNo="POS-"+data.requestId;
  return prisma.$transaction(async tx=>{
    const active=await tx.$queryRaw<{id:string}[]>`SELECT s.id FROM "Shop" s JOIN "User" u ON u."shopId"=s.id WHERE s.id=${user.shopId} AND u.id=${user.id} AND u.status='ACTIVE' AND s."businessType" IN ('KIRYANA','RETAIL','WHOLESALE','APPAREL','ELECTRONICS') FOR SHARE OF s,u`;
    if(!active.length)throw new DeskError("Workspace access changed. Refresh the counter.",409);
    await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${user.shopId+":"+invoiceNo}, 0))`;
    const prior=await tx.invoice.findUnique({where:{shopId_invoiceNo:{shopId:user.shopId,invoiceNo}},include:{items:{select:{productId:true,quantity:true}}}});
    if(prior){
      const same=prior.customerId===(data.customerId??null)&&prior.createdById===user.id&&prior.channel==="QUICK_POS"&&prior.items.length===data.lines.length&&
        data.lines.every(l=>prior.items.some(i=>i.productId===l.productId&&i.quantity===l.quantity))&&
        Math.round(Number(prior.total)*100)===data.lines.reduce((sum,l)=>sum+l.expectedPaisa*l.quantity,0);
      if(!same)throw new DeskError("That receipt reference belongs to another sale.",409);
      return summary(prior);
    }
    if(data.customerId && !await tx.customer.findFirst({where:{id:data.customerId,shopId:user.shopId,status:"ACTIVE"},select:{id:true}}))throw new DeskError("Customer not found in this shop.",404);
    const locked=await lockActiveProductsForSale(tx,user.shopId,data.lines);
    const meta=await tx.product.findMany({where:{shopId:user.shopId,id:{in:ids}},select:{id:true,discountRate:true,taxRate:true,warehouseBalances:{where:{quantity:{gt:0}},select:{quantity:true}}}});
    const items=data.lines.map(line=>{
      const p=locked.get(line.productId)!;const m=meta.find(x=>x.id===p.id)!;
      const floor=p.stockQty-m.warehouseBalances.reduce((s,r)=>s+r.quantity,0);
      if(line.quantity>floor)throw new DeskError(p.name+" has only "+floor+" on the shop floor.",409);
      if(Number(m.taxRate)>100||Number(m.discountRate)>100) throw new DeskError("Check the tax and discount on "+p.name+" before selling.",409);
      const rate=quoteUnit(Number(p.salePrice),Number(m.discountRate),Number(m.taxRate));
      if(rate.payable!==line.expectedPaisa)throw new DeskError("The price of "+p.name+" changed. Refresh the cart before taking cash.",409);
      return {p,quantity:line.quantity,rate};
    });
    const sum=(key:"base"|"discount"|"tax"|"payable")=>items.reduce((s,i)=>s+i.rate[key]*i.quantity,0);
    if([sum("base"),sum("tax"),sum("payable"),sum("discount")].some(n=>!Number.isSafeInteger(n)||n>999999999999))throw new DeskError("This bill exceeds the allowed amount.");
    const total=sum("payable")/100;
    const inv=await tx.invoice.create({data:{shopId:user.shopId,customerId:data.customerId||null,createdById:user.id,invoiceNo,receiptNo:"R-"+data.requestId.slice(0,12).toUpperCase(),channel:"QUICK_POS",status:"PAID",subtotal:sum("base")/100,discount:sum("discount")/100,tax:sum("tax")/100,total,paidAmount:total,dueAmount:0,paymentBreakdown:{CASH:total},items:{create:items.map(({p,rate,quantity})=>({productId:p.id,quantity,costPrice:p.costPrice,unitPrice:rate.base/100,total:rate.base*quantity/100}))}},include:{items:{include:{product:{select:{name:true}}}}}});
    if(total>0) await syncAutomaticInvoicePayment(tx,{shopId:user.shopId,invoice:inv,amount:total,invoicePaidAmount:total,method:"CASH",createdById:user.id});
    await decrementStockForSale(tx,{shopId:user.shopId,userId:user.id,invoiceNo,lines:data.lines,products:locked,notes:"Quick counter cash sale"});
    await tx.activityLog.create({data:{shopId:user.shopId,userId:user.id,type:"INVOICE_CREATED",title:"Counter sale "+inv.receiptNo,details:"Cash · PKR "+total}});
    return summary(inv);
  });
}
