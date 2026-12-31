import "server-only";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/permissions";
import { invoiceTotals, localDate, normalizeLabelValue, parseKitchenLines, printMoney, type PrintDocument, type PrintKind } from "./document";

type Viewer = { role: UserRole; shopId: string; shop: { name: string; city: string; address: string | null; currency: string; businessType: string | null } };
const invoiceHeader = { invoiceNo: true, status: true, receiptNo: true, invoiceDate: true, subtotal: true, discount: true, tax: true, total: true, loyaltyDiscount: true, paidAmount: true, dueAmount: true } as const;
const pretty = (s: string) => s.toLowerCase().replace(/_/g," ").replace(/^./, s => s.toUpperCase());

export async function loadPrintDocument(user: Viewer, kind: PrintKind, id: string): Promise<PrintDocument | null> {
  if (!id || id.length > 128) return null;
  const { shopId, shop } = user;
  const common = { kind, shop: shop.name, address: [shop.address, shop.city].filter(Boolean).join(", ") };
  if (kind === "invoice") {
    if (!can(user.role, "invoices", "read")) return null;
    const i = await prisma.invoice.findFirst({ where: { id, shopId }, select: { ...invoiceHeader, customer: { select: { name: true, shopId: true } },
      items: { select: { quantity: true, unitPrice: true, total: true, product: { select: { name: true, shopId: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
    if (!i || i.items.some(r => r.product.shopId !== shopId) || (i.customer && i.customer.shopId !== shopId)) return null;
    const meta: [string,string][] = [];
    if (i.customer) meta.push(["Customer", i.customer.name]);
    if (i.receiptNo && i.receiptNo !== i.invoiceNo) meta.push(["Receipt", i.receiptNo]);
    return { ...common, number: i.invoiceNo, date: localDate(i.invoiceDate), title: i.status === "PAID" ? "Sales receipt" : "Sales invoice", status: pretty(i.status), meta,
      lines: i.items.map(r => ({ name: r.product.name, qty: String(r.quantity), price: printMoney(r.unitPrice, shop.currency), amount: printMoney(r.total, shop.currency) })), totals: invoiceTotals(i, shop.currency) };
  }
  if (kind === "label") {
    if (!can(user.role, "products", "read")) return null;
    const p = await prisma.product.findFirst({ where: { id, shopId }, select: { name: true, sku: true, barcode: true, salePrice: true, unit: true } });
    if (!p) return null;
    return { ...common, title: p.name, number: p.sku, barcode: normalizeLabelValue(p.barcode, p.sku),
      meta: [["Price", printMoney(p.salePrice, shop.currency)], ["Unit", p.unit]], lines: [] };
  }
  if (kind === "movement") {
    if (!["WAREHOUSE","WHOLESALE"].includes(shop.businessType ?? "") || !can(user.role, "products", "read")) return null;
    const m = await prisma.warehouseMove.findFirst({ where: { id, shopId }, select: { id: true, kind: true, quantity: true, beforeTotal: true, afterTotal: true, fromName: true, toName: true, note: true, createdAt: true, product: { select: { shopId: true, name: true, sku: true, unit: true } } } });
    if (!m || m.product.shopId !== shopId) return null;
    const titles: Record<string, string> = { RECEIVE: "Goods received", DISPATCH: "Dispatch slip", TRANSFER: "Transfer slip", COUNT: "Stock count" };
    const meta: [string,string][] = [];
    if (m.fromName) meta.push([m.kind === "COUNT" ? "Location" : "From", m.fromName]);
    if (m.toName) meta.push(["To",m.toName]);
    if (m.note) meta.push(["Note", m.note]);
    return { ...common, title: titles[m.kind] || "Stock slip", number: m.id.slice(-8).toUpperCase(), date: localDate(m.createdAt), meta,
      lines: [{ name: m.product.name, detail: m.product.sku, qty: m.quantity + " " + m.product.unit }], totals: [{ label:"Stock before",value:String(m.beforeTotal) },{ label:"Stock after",value:String(m.afterTotal),emphasis:true }] };
  }
  if (shop.businessType !== "RESTAURANT" || !can(user.role, "invoices", "read")) return null;
  const t = await prisma.restaurantTicket.findFirst({ where: { id, shopId }, select: { id: true, kind: true, tableLabel: true, state: true, createdAt: true, lines: true, invoiceId: true } });
  if (!t || ["REQUESTED","DECLINED","CANCELLED"].includes(t.state)) return null;
  const snapshot = parseKitchenLines(t.lines);
  if (!snapshot) return null;
  const meta: [string,string][] = [["Service", pretty(t.kind)]];
  if (t.tableLabel) meta.push(["Table", t.tableLabel]);
  if (kind === "kitchen") return { ...common, address: undefined, title: "Kitchen ticket", number: t.id.slice(-8).toUpperCase(), date: localDate(t.createdAt),
    status: pretty(t.state), meta, lines: snapshot.map(r => ({ name: r.name, detail: r.modifier || undefined, qty: String(r.quantity) })) };
  if (t.state !== "CLOSED" || !t.invoiceId) return null;
  const i = await prisma.invoice.findFirst({ where: { id: t.invoiceId, shopId }, select: invoiceHeader });
  if (!i) return null;
  return { ...common, title: "Restaurant receipt", number: i.invoiceNo, date: localDate(i.invoiceDate), status: pretty(i.status), meta,
    lines: snapshot.map(r => ({ name: r.name, qty: String(r.quantity), detail: r.modifier || undefined, price: printMoney(r.pricePaisa / 100, shop.currency), amount: printMoney((r.pricePaisa * r.quantity) / 100, shop.currency) })),
    totals: invoiceTotals(i, shop.currency) };
}
