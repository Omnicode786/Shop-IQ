import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { BusinessSetup } from "@/components/workspace/business-setup";
export default async function SetupPage(){
  const user=await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect(user.role === "MANAGER" ? "/admin/dashboard" : "/staff/dashboard");
  if (user.shop.businessType !== null) redirect("/admin/dashboard");
  return <BusinessSetup current={null} shop={user.shop.name}/>;
}

