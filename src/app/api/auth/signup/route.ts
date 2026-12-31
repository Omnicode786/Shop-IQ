import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { signupInput } from "@/lib/account-input";
import { apiError } from "@/lib/api-response";
export async function POST(request: Request) {
  try {
    const parsed=signupInput.safeParse(await request.json());
    if(!parsed.success)return NextResponse.json({error:"Enter your business, name, a valid email, and a password of 8 to 72 bytes."},{status:400});
    const { shopName, name, email, password }=parsed.data;
    const existing=await prisma.user.findUnique({where:{email},select:{id:true}});
    if(existing)return NextResponse.json({error:"Email already exists."},{status:409});
    const passwordHash=await bcrypt.hash(password,12);
    const shop=await prisma.shop.create({data:{name:shopName,city:"Karachi",users:{create:{name,email,passwordHash,role:"ADMIN"}}},select:{id:true,users:{select:{id:true,role:true,name:true,email:true}}}});
    const user=shop.users[0];
    await createSession({sub:user.id,shopId:shop.id,role:user.role,name:user.name,email:user.email});
    return NextResponse.json({ok:true,redirectTo:"/admin/dashboard"});
  }catch(error){return apiError(error,"Unable to create workspace right now.");}
}
