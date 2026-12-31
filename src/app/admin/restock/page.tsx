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
 return <main className="mx-auto max-w-3xl space-y-4"><header><p className="text-sm font-semibold text-emerald-700">Stock / Restock</p><h1 className="mt-1 text-3xl font-bold">What to buy</h1><p className="mt-1 text-sm">A shopping list from your actual stock. Incoming orders are already counted.</p></header>
 {!visible.length?<section className="rounded-xl border p-5"><PackageCheck aria-hidden="true"/><h2 className="font-bold">{page===1?"Nothing needs buying":"No more items"}</h2><p className="text-sm">The list updates when quantities or reorder levels change.</p></section>:
 <section className="space-y-2">{visible.map(r=><article key={r.id} className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4"><div><p className="text-xs text-muted-foreground">{r.supplier||"No supplier linked"}</p><strong>{r.name}</strong><p className="text-sm">{r.stockQty} on hand{r.onOrder>0?" · "+r.onOrder+" on order":""}</p></div><div className="text-right"><span className="text-xs">Suggested</span><p className="font-bold">{restockSuggestion(r.stockQty,r.reorderLevel,r.reorderQuantity,r.onOrder,r.packSize)} {r.unit}</p></div></article>)}</section>}
 <div className="flex flex-wrap gap-4">{page>1&&<Link className="underline" href={"/admin/restock?page="+(page-1)}>Previous</Link>}{rows.length>limit&&<Link className="underline" href={"/admin/restock?page="+(page+1)}>Next</Link>}</div>
 <Link href="/admin/purchases" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-800 px-4 font-semibold text-white"><ShoppingBasket size={16}/>Open purchases</Link><details><summary className="cursor-pointer text-sm">How quantities are chosen</summary><p className="mt-2 text-sm">When available stock is at or below the reorder level we suggest enough to cover that level plus the usual refill. Packs round up. This is a suggestion, not an order.</p></details></main>
}
