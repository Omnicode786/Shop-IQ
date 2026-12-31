import { redirect,notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { counterShop,warehouseShop,kinds,type MoveKind } from "@/lib/warehouse/rules";
import { Counter } from "./counter";
import { Warehouse } from "./warehouse";
export async function CounterPage(){
  const user=await getCurrentUser();if(!user)redirect("/login");
  if(!counterShop(user.shop.businessType)||!can(user.role,"invoices","create"))notFound();
  return <Counter who={user.shopId+":"+user.id} base={user.role==="STAFF"?"/staff":"/admin"}/>;
}
export async function WarehousePage({searchParams:pendingParams}:{searchParams:Promise<{view?:string}>}){
  const searchParams=await pendingParams;
  const user=await getCurrentUser();if(!user)redirect("/login");
  if(!warehouseShop(user.shop.businessType)||!can(user.role,"products","read"))notFound();
  const view=String(searchParams.view||"receive").toUpperCase() as MoveKind;
  return <Warehouse who={user.shopId+":"+user.id} base={user.role==="STAFF"?"/staff":"/admin"} first={kinds.includes(view)?view:"RECEIVE"} mayWrite={can(user.role,"products","update")}/>;
}
