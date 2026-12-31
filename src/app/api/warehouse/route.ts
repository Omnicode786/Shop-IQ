import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { apiError, forbidden, unauthorized } from "@/lib/api-response";
import { can } from "@/lib/permissions";
import { applyAction, friendlyError, payload, snapshot } from "@/lib/warehouse/stock";
import { warehouseShop } from "@/lib/warehouse/rules";
export const dynamic = "force-dynamic";
export async function GET(req:Request) {
  try{
    const user=await getCurrentUser(); if(!user) return unauthorized();
    if(!warehouseShop(user.shop.businessType)||!can(user.role,"products","read"))return forbidden();
    const q=(new URL(req.url).searchParams.get("q")||"").trim().slice(0,100);
    return NextResponse.json(await snapshot(user.shopId,q),{headers:{"Cache-Control":"private, no-store"}});
  }catch(e){return apiError(e,"Could not open stock register.");}
}
export async function POST(req:Request) {
  try{
    const user=await getCurrentUser(); if(!user) return unauthorized();
    if(!warehouseShop(user.shop.businessType)||!can(user.role,"products","update"))return forbidden();
    return NextResponse.json(await applyAction(user,payload.parse(await req.json())));
  }catch(e){const known=friendlyError(e);if(known)return NextResponse.json({error:known.error},{status:known.status});return apiError(e,"Stock was not updated.");}
}
