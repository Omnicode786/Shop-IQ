import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth";
import {apiError,forbidden,unauthorized} from "@/lib/api-response";
import {can} from "@/lib/permissions";
import {editIntake,purchaseEdit} from "@/lib/warehouse/purchase-intake";
import {DeskError} from "@/lib/warehouse/rules";
type Context={params:Promise<{id:string}>};
export async function PATCH(req:Request,{params}:Context){
 try{const u=await getCurrentUser();if(!u)return unauthorized();if(!can(u.role,"purchases","update"))return forbidden();
  const purchase=await editIntake(u,(await params).id,purchaseEdit.parse(await req.json()));return NextResponse.json({purchase});
 }catch(e){if(e instanceof DeskError)return NextResponse.json({error:e.message},{status:e.status});return apiError(e,"Unable to update purchase.");}
}
export async function DELETE(_:Request,{params}:Context){
 try{const u=await getCurrentUser();if(!u)return unauthorized();if(!can(u.role,"purchases","delete"))return forbidden();
  await editIntake(u,(await params).id,{status:"CANCELLED"});return NextResponse.json({ok:true});
 }catch(e){if(e instanceof DeskError)return NextResponse.json({error:e.message},{status:e.status});return apiError(e,"Unable to cancel purchase.");}
}
