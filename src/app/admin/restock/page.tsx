import {getServerCopy} from "@/lib/i18n/server";
import {Prisma} from "@prisma/client";
import {redirect} from "next/navigation";
import Link from "next/link";
import {PackageCheck,ShoppingBasket} from "lucide-react";
import {getCurrentUser} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {restockSuggestion} from "@/lib/restock";
export const dynamic="force-dynamic";
type Row={id:string;name:string;unit:string;stockQty:number;reorderLevel:number;reorderQuantity:number;packSize:number|null;supplier:string|null;onOrder:number};
export default async function RestockPage({searchParams: pendingParams}:{searchParams?:Promise<{page?:string}>}){
  const ui = await getServerCopy();
 const searchParams=await pendingParams;
 const u=await getCurrentUser();if(!u)redirect("/login");if(u.role==="STAFF")redirect("/staff/dashboard");
 const page=Math.min(100000,Math.max(1,Math.floor(Number(searchParams?.page)||1))), limit=40;
 const rows=await prisma.$queryRaw<Row[]>(Prisma.sql`
 SELECT p.id,p.name,p.unit,p."stockQty",p."reorderLevel",p."reorderQuantity",p."packSize",s.name AS supplier,
    COALESCE(o.qty,0)::int AS "onOrder"
 FROM "Product" p LEFT JOIN "Supplier" s ON s.id=p."supplierId" AND s."shopId"=p."shopId"
 LEFT JOIN LATERAL (SELECT SUM(i.quantity) AS qty FROM "PurchaseItem" i JOIN "Purchase" po ON po.id=i."purchaseId"
 WHERE i."productId"=p.id AND po."shopId"=p."shopId" AND po.status='ORDERED'
 AND NOT EXISTS(SELECT 1 FROM "StockMovement" m WHERE m."shopId"=po."shopId" AND m."productId"=p.id AND m.type='PURCHASE' AND m.reference=po."purchaseNo")) o ON TRUE
 WHERE p."shopId"=${u.shopId} AND p.status='ACTIVE' AND p."stockQty"<=p."reorderLevel"
 AND p."productType" IS DISTINCT FROM 'MENU_DISH' AND p."stockQty"+COALESCE(o.qty,0)<=p."reorderLevel"
 ORDER BY s.name NULLS LAST,p."stockQty"-p."reorderLevel",p.name,p.id LIMIT ${limit+1} OFFSET ${(page-1)*limit}`);
 const visible=rows.slice(0,limit);
 return <div className="mx-auto max-w-3xl space-y-4"><header><p className="text-sm font-semibold sq-tone-ink">{ui("Stock / Restock")}</p><h1 className="mt-1 text-3xl font-bold">{ui("What to buy")}</h1><p className="mt-1 text-sm">{ui("A shopping list from your actual stock. Incoming orders are already counted.")}</p></header>
 {!visible.length?<section className="surface-card p-5"><PackageCheck aria-hidden="true"/><h2 className="font-bold">{page===1?ui("Nothing needs buying"):ui("No more items")}</h2><p className="text-sm">{ui("The list updates when quantities or reorder levels change.")}</p></section>:
 <section className="space-y-2">{visible.map(r=><article key={r.id} className="flex items-center justify-between gap-4 surface-card p-4"><div><p className="text-xs text-muted-foreground">{r.supplier||ui("No supplier linked")}</p><strong>{r.name}</strong><p className="text-sm">{r.stockQty} {ui("on hand")}{r.onOrder>0?" · "+r.onOrder+ui(" on order"):""}</p></div><div className="text-right"><span className="text-xs">{ui("Suggested")}</span><p className="font-bold">{restockSuggestion(r.stockQty,r.reorderLevel,r.reorderQuantity,r.onOrder,r.packSize)} {r.unit}</p></div></article>)}</section>}
 <div className="flex flex-wrap gap-4">{page>1&&<Link className="underline" href={"/admin/restock?page="+(page-1)}>{ui("Previous")}</Link>}{rows.length>limit&&<Link className="underline" href={"/admin/restock?page="+(page+1)}>{ui("Next")}</Link>}</div>
 <Link href="/admin/purchases" className="inline-flex min-h-11 items-center gap-2 sq-action-button px-4 font-semibold"><ShoppingBasket size={16}/>{ui("Open purchases")}</Link><details><summary className="cursor-pointer text-sm">{ui("How quantities are chosen")}</summary><p className="mt-2 text-sm">{ui("When available stock is at or below the reorder level we suggest enough to cover that level plus the usual refill. Packs round up. This is a suggestion, not an order.")}</p></details></div>
}
