import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {apiError,forbidden,unauthorized} from "@/lib/api-response";
import {can} from "@/lib/permissions";
import {counterShop} from "@/lib/warehouse/rules";
import {prisma} from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function GET(req:Request){
  try{const user=await getCurrentUser();if(!user)return unauthorized();
    if(!counterShop(user.shop.businessType)||!can(user.role,"invoices","create")||!can(user.role,"customers","read"))return forbidden();
    const q=(new URL(req.url).searchParams.get("q")||"").trim().slice(0,80);
    const customers=q.length<2?[]:await prisma.customer.findMany({where:{shopId:user.shopId,status:"ACTIVE",name:{contains:q,mode:"insensitive"}},select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}],take:15});
    return NextResponse.json({customers},{headers:{"Cache-Control":"private, no-store"}});
  }catch(e){return apiError(e,"Could not search customers.");}
}
