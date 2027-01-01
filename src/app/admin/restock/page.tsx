import {getServerCopy} from "@/lib/i18n/server";
import {Prisma} from "@prisma/client";
import {redirect} from "next/navigation";
import Link from "next/link";
import {ArrowRight, ChevronDown, PackageCheck, ShoppingBasket} from "lucide-react";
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
 return <div className="mx-auto max-w-[900px] space-y-4"><header className="flex flex-wrap items-end justify-between gap-4"><div className="min-w-0"><p className="text-xs font-semibold sq-tone-ink">{ui("Stock / Restock")}</p><h1 className="mt-1 text-[clamp(1.65rem,3vw,2.35rem)] leading-[1.12] tracking-tight font-bold">{ui("What to buy")}</h1><p className="mt-2 text-sm text-muted-foreground max-w-[45ch]">{ui("A shopping list from your actual stock. Incoming orders are already counted.")}</p></div><Link href="/admin/purchases" className="inline-flex min-h-11 items-center justify-center gap-2 sq-action-button px-4 text-sm font-semibold max-sm:w-full"><ShoppingBasket size={17} aria-hidden="true"/>{ui("Open purchases")}<ArrowRight size={16} aria-hidden="true"/></Link></header>
 {!visible.length?<section className="surface-card text-center grid justify-items-center gap-2 p-8"><div className="sq-success-message rounded-[var(--sq-control-radius)] p-3"><PackageCheck size={24} aria-hidden="true"/></div><h2 className="font-bold">{page===1?ui("Nothing needs buying"):ui("No more items")}</h2><p className="text-sm">{ui("The list updates when quantities or reorder levels change.")}</p></section>:
 <section className="surface-card p-3.5 sm:p-5 divide-y divide-border">{visible.map(r=><article key={r.id} className="grid grid-cols-[minmax(0,1fr)_minmax(5.2rem,auto)] items-center gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="text-xs text-muted-foreground break-words">{r.supplier||ui("No supplier linked")}</p><strong className="block mt-1 break-words leading-snug">{r.name}</strong><p className="text-sm text-muted-foreground mt-1 tabular-nums">{r.stockQty} {ui("on hand")}{r.onOrder>0?" · "+r.onOrder+ui(" on order"):""}</p></div><div className="rounded-[var(--sq-control-radius)] border border-border bg-muted/40 px-3 py-2 text-right min-w-0"><span className="text-xs text-muted-foreground">{ui("Suggested")}</span><p className="font-bold text-lg leading-snug tabular-nums break-words">{restockSuggestion(r.stockQty,r.reorderLevel,r.reorderQuantity,r.onOrder,r.packSize)} <small className="text-xs">{r.unit}</small></p></div></article>)}</section>}
 <div className="flex flex-wrap gap-4">{page>1&&<Link className="underline" href={"/admin/restock?page="+(page-1)}>{ui("Previous")}</Link>}{rows.length>limit&&<Link className="underline" href={"/admin/restock?page="+(page+1)}>{ui("Next")}</Link>}</div>
 <details className="surface-card px-4 py-2"><summary className="flex items-center justify-between gap-3 min-h-11 cursor-pointer text-sm font-semibold list-none">{ui("How quantities are chosen")}<ChevronDown size={16} aria-hidden="true"/></summary><p className="mt-2 text-sm">{ui("When available stock is at or below the reorder level we suggest enough to cover that level plus the usual refill. Packs round up. This is a suggestion, not an order.")}</p></details></div>
}
