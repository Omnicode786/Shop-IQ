import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";import {prisma} from "@/lib/prisma";import {can} from "@/lib/permissions";import {apiError,forbidden,unauthorized} from "@/lib/api-response";
export const dynamic="force-dynamic";
export async function GET(req:Request){
 try{const u=await getCurrentUser();if(!u)return unauthorized();if(!can(u.role,"purchases","update"))return forbidden();
 const q=(new URL(req.url).searchParams.get("q")||"").trim().slice(0,80);
 const data=await prisma.purchase.findMany({where:{shopId:u.shopId,status:{in:["ORDERED","PARTIAL"]},...(q?{OR:[{purchaseNo:{contains:q,mode:"insensitive" as const}},{supplier:{name:{contains:q,mode:"insensitive" as const}}}]}:{})},take:35,orderBy:[{purchaseDate:"desc"},{id:"desc"}],select:{id:true,purchaseNo:true,supplier:{select:{name:true}},items:{select:{productId:true,quantity:true,product:{select:{name:true,unit:true}}}}}});
 const moves=data.length?await prisma.stockMovement.groupBy({by:["reference","productId"],where:{shopId:u.shopId,type:"PURCHASE",reference:{in:data.map(p=>p.purchaseNo)}},_sum:{quantity:true}}):[];
 const totals=new Map(moves.map(m=>[JSON.stringify([m.reference,m.productId]),m._sum.quantity||0]));
 const orders=data.map(p=>{const items=new Map<string,{productId:string;name:string;unit:string;ordered:number;received:number}>();for(const i of p.items){const a=items.get(i.productId)||{productId:i.productId,name:i.product.name,unit:i.product.unit,ordered:0,received:totals.get(JSON.stringify([p.purchaseNo,i.productId]))||0};a.ordered+=i.quantity;items.set(i.productId,a);}return {id:p.id,no:p.purchaseNo,supplier:p.supplier?.name||"Supplier",items:[...items.values()]};});
 return NextResponse.json({orders},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return apiError(e,"Could not open the delivery register.");}
}
