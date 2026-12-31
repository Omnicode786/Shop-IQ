import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, forbidden, unauthorized } from "@/lib/api-response";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { deskProducts,friendlyError } from "@/lib/warehouse/stock";
import { cashSale,chargeCash } from "@/lib/warehouse/counter";
import { counterShop } from "@/lib/warehouse/rules";
import { InsufficientStockError,SaleProductNotFoundError } from "@/lib/invoice-stock";
export const dynamic="force-dynamic";
export async function GET(req:Request){
  try{
    const user=await getCurrentUser();if(!user)return unauthorized();
    if(!counterShop(user.shop.businessType)||!can(user.role,"invoices","create"))return forbidden();
    const q=(new URL(req.url).searchParams.get("q")||"").trim().slice(0,100);
    return NextResponse.json({products:await deskProducts(prisma,user.shopId,q)},{headers:{"Cache-Control":"private, no-store"}});
  }catch(e){return apiError(e,"Could not open counter.");}
}
export async function POST(req:Request){
  try{
    const user=await getCurrentUser();if(!user)return unauthorized();
    if(!counterShop(user.shop.businessType)||!can(user.role,"invoices","create"))return forbidden();
    return NextResponse.json({receipt:await chargeCash(user,cashSale.parse(await req.json()))});
  }catch(e){const known=friendlyError(e);if(known)return NextResponse.json({error:known.error},{status:known.status});
    if(e instanceof InsufficientStockError||e instanceof SaleProductNotFoundError)return NextResponse.json({error:e.message},{status:409});
    return apiError(e,"Could not confirm the receipt. Retry the same sale.");
  }
}
