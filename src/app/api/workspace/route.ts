import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BUSINESS_TYPES, hasWarehouse } from "@/lib/business-types";
import { apiError, unauthorized, forbidden } from "@/lib/api-response";
export const dynamic = "force-dynamic";
const options = z.object({ businessType: z.enum(BUSINESS_TYPES) }).strict();
function workspace(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) {
  return { shopId:user.shopId, name:user.shop.name, currency:user.shop.currency,
    businessType:user.shop.businessType, canConfigure:user.role === "ADMIN" };
}
export async function GET() {
  try {
    const user=await getCurrentUser(); if (!user) return unauthorized();
    return NextResponse.json({workspace:workspace(user)}, {headers:{"Cache-Control":"private, no-store"}});
  } catch(e) {return apiError(e,"Unable to load this workspace.");}
}
export async function PATCH(request: Request) {
  try {
    const user=await getCurrentUser(); if(!user) return unauthorized();
    if(user.role!=="ADMIN") return forbidden();
    const {businessType}=options.parse(await request.json());
    await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "Shop" WHERE id=${user.shopId} FOR UPDATE`;
      if(user.shop.businessType==="RESTAURANT" && businessType!=="RESTAURANT"){
        const pending=await tx.restaurantTicket.count({where:{shopId:user.shopId,state:{notIn:["CLOSED","DECLINED"]}}});
        const bookings=await tx.restaurantReservation.count({where:{shopId:user.shopId,state:{in:["BOOKED","SEATED"]}}});
        if(pending||bookings)throw new Error("ACTIVE_RESTAURANT");
        await tx.restaurantProfile.updateMany({where:{shopId:user.shopId},data:{directOpen:false}});
      }
      if(hasWarehouse(user.shop.businessType) && !hasWarehouse(businessType)){
        if(await tx.warehouseBalance.findFirst({where:{shopId:user.shopId,quantity:{gt:0}},select:{locationId:true}}))throw new Error("ALLOCATED_STOCK");
      }
      const updated=await tx.shop.updateMany({where:{id:user.shopId,businessType:user.shop.businessType},data:{businessType}});
      if(updated.count!==1) throw new Error("WORKSPACE_CHANGED");
      if(user.shop.businessType!==businessType) await tx.activityLog.create({data:{
        shopId:user.shopId,userId:user.id,type:"WORKSPACE_MODEL_CHANGED",title:"Workspace model set to "+businessType }});
    });
    return NextResponse.json({workspace:{...workspace(user),businessType}});
  } catch(e) {
    if(e instanceof Error && e.message==="ACTIVE_RESTAURANT")return NextResponse.json({error:"Finish or cancel open orders and bookings before changing business type."},{status:409});
    if(e instanceof Error && e.message==="ALLOCATED_STOCK")return NextResponse.json({error:"Move stock from named bins to the shop floor before leaving the warehouse workspace."},{status:409});
    if(e instanceof Error && e.message==="WORKSPACE_CHANGED") return NextResponse.json({error:"Workspace changed on another device. Refresh and try again."},{status:409});
    return apiError(e,"Unable to save your business type.");
  }
}
