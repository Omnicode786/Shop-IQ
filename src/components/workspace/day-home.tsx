import { karachiWorkday } from "@/lib/local-workday";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { BusinessHome, type HomeSignal } from "./business-home";
import { isBusinessType } from "@/lib/business-types";

export async function DayHome() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const kind = isBusinessType(user.shop.businessType) ? user.shop.businessType : null;
  if (user.role === "ADMIN" && !kind) redirect("/admin/setup");
  const shopId = user.shopId;
  const now = new Date();
  const range = karachiWorkday(now);
  let signals: HomeSignal[];
  if (kind === "RESTAURANT") {
    const [orders,dishes] = await Promise.all([
      prisma.restaurantTicket.count({ where: { shopId, state:{in:["REQUESTED","QUEUED","COOKING","READY"]} } }),
      prisma.restaurantDish.count({ where: { shopId, active:true } })
    ]);
    signals = [
      {label:"Open kitchen tickets",urdu:"Pending orders",value:orders,icon:"kitchen",href:"restaurant?view=kitchen"},
      {label:"Dishes on the menu",urdu:"Menu ke khanay",value:dishes,icon:"menu",href:"restaurant?view=menu"}
    ];
  } else {
    const lowStock = prisma.product.count({ where: { shopId, status: "ACTIVE", stockQty: { lte: prisma.product.fields.reorderLevel } } });
    const warehouse = kind === "WAREHOUSE";
    const [count,low] = await Promise.all([warehouse ? prisma.warehouseMove.count({where:{shopId,createdAt:range}}) :
      prisma.invoice.count({where:{shopId, status:{notIn:["CANCELLED","DRAFT"]},invoiceDate:range, ...(user.role==="STAFF" ? { createdById:user.id } : {})}}),lowStock]);
    signals = [
      warehouse ? {label:"Stock movements today",urdu:"Aaj ki stock entries",value:count,icon:"transfer",href:"warehouse"}
        : {label:user.role==="STAFF" ? "Your bills today" : "Bills today",urdu:user.role==="STAFF" ? "Aaj ke aap ke bills" : "Aaj ke bills",value:count,icon:"bills",href:"billing?period=today"},
      {label:"Items running low",urdu:"Stock kam hai",value:low,icon:"stock",href:user.role === "STAFF" ? "products?stock=low" : "restock"}
    ];
  }
  return <BusinessHome kind={kind} role={user.role} firstName={user.name.trim().split(/\s+/)[0]} signals={signals}
    date={new Intl.DateTimeFormat("en-PK",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Karachi"}).format(now)}/>;
}

