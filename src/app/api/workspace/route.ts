import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BUSINESS_TYPES } from "@/lib/business-types";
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
      const updated=await tx.shop.updateMany({where:{id:user.shopId,businessType:user.shop.businessType},data:{businessType}});
      if(updated.count!==1) throw new Error("WORKSPACE_CHANGED");
      if(user.shop.businessType!==businessType) await tx.activityLog.create({data:{
        shopId:user.shopId,userId:user.id,type:"WORKSPACE_MODEL_CHANGED",title:"Workspace model set to "+businessType }});
    });
    return NextResponse.json({workspace:{...workspace(user),businessType}});
  } catch(e) {
    if(e instanceof Error && e.message==="WORKSPACE_CHANGED") return NextResponse.json({error:"Workspace changed on another device. Refresh and try again."},{status:409});
    return apiError(e,"Unable to save your business type.");
  }
}
