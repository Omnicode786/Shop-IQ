import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isBusinessType } from "@/lib/business-types";
import { BusinessSetup } from "@/components/workspace/business-setup";
export default async function SetupPage(){
  const user=await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect(user.role === "MANAGER" ? "/admin/dashboard" : "/staff/dashboard");
  return <BusinessSetup current={isBusinessType(user.shop.businessType) ? user.shop.businessType : null} shop={user.shop.name}/>;
}

