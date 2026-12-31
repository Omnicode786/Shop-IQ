import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/workspace/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { isBusinessType } from "@/lib/business-types";
import { isAdminRole } from "@/lib/workspace";
export default async function WorkspaceLayout({children}:{children:ReactNode}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isAdminRole(user.role)) redirect("/staff/dashboard");
  return <AppShell role={user.role} name={user.shop.name} kind={isBusinessType(user.shop.businessType) ? user.shop.businessType : null}>{children}</AppShell>;
}

