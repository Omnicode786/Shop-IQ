import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {apiError,forbidden,unauthorized} from "@/lib/api-response";
import {can} from "@/lib/permissions";
import {prisma} from "@/lib/prisma";
import {createIntake,purchaseIn} from "@/lib/warehouse/purchase-intake";
import {DeskError} from "@/lib/warehouse/rules";
export async function GET(){
  try{const u=await getCurrentUser();if(!u)return unauthorized();if(!can(u.role,"purchases","read"))return forbidden();
    const purchases=await prisma.purchase.findMany({where:{shopId:u.shopId},include:{supplier:true,items:{include:{product:true}}},orderBy:{purchaseDate:"desc"},take:150});
    return NextResponse.json({purchases});
  }catch(e){return apiError(e,"Unable to load purchases.");}
}
export async function POST(req:Request){
 try{const u=await getCurrentUser();if(!u)return unauthorized();if(!can(u.role,"purchases","create"))return forbidden();
  const purchase=await createIntake(u,purchaseIn.parse(await req.json()));return NextResponse.json({purchase});
 }catch(e){if(e instanceof DeskError)return NextResponse.json({error:e.message},{status:e.status});return apiError(e,"Unable to create purchase.");}
}
