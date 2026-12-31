import { redirect } from "next/navigation";
import {getCurrentUser} from "@/lib/auth";
import {GrowthDesk} from "@/components/growth/growth-desk";
export default async function GrowthPage(){const u=await getCurrentUser();if(!u)redirect("/login");if(u.role==="STAFF")redirect("/staff/dashboard");return <GrowthDesk/>;}