export const PRINT_KINDS = ["invoice", "kitchen", "restaurant-receipt", "movement", "label"] as const;
export type PrintKind = typeof PRINT_KINDS[number];
export type Paper = "58" | "80" | "A4";

export interface PrintDocument {
  kind: PrintKind;
  shop: string;
  address?: string;
  title: string;
  number: string;
  date?: string;
  status?: string;
  meta: [string, string][];
  lines: { name: string; detail?: string; qty?: string; price?: string; amount?: string }[];
  totals?: { label: string; value: string; emphasis?: boolean }[];
  barcode?: string;
}
export const isPrintKind = (s: string): s is PrintKind => PRINT_KINDS.some(k => k === s);
export function printHref(kind: PrintKind, id: string) {
  return "/print/" + kind + "/" + encodeURIComponent(id);
}
export function printMoney(value: unknown, currency = "PKR") {
  const n = Number(value);
  if (!Number.isFinite(n)) throw Error("Invalid amount");
  return currency + " " + new Intl.NumberFormat("en-PK", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
}
export const localDate = (value: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(value);
export function normalizeLabelValue(barcode: string | null, sku: string) {
  // Never silently change a code: a scanner must return the exact catalog value.
  const value = barcode || sku;
  return /^[\x20-\x7E]{1,80}$/.test(value) ? value : undefined;
}
export function parseKitchenLines(lines: unknown) {
  if (!Array.isArray(lines) || lines.length === 0) return null;
  const visible: { name: string; quantity: number; modifier: string | null; pricePaisa: number }[] = [];
  for (const row of lines) {
    if (!row || typeof row !== "object" || typeof row.name !== "string" || !row.name.trim() ||
        !Number.isSafeInteger(row.quantity) || row.quantity < 1 || !Number.isSafeInteger(row.pricePaisa) || row.pricePaisa < 0) return null;
    visible.push({ name: row.name, quantity: row.quantity, modifier: typeof row.modifier === "string" ? row.modifier : null, pricePaisa: row.pricePaisa });
  }
  return visible;
}
export function invoiceTotals(invoice: { subtotal: unknown; discount: unknown; loyaltyDiscount: unknown; tax: unknown; total: unknown; paidAmount: unknown; dueAmount: unknown; status: string }, currency: string) {
  return [
    { label: "Subtotal", value: printMoney(invoice.subtotal, currency) },
    ...(Number(invoice.discount) ? [{ label: "Discount", value: "−" + printMoney(invoice.discount, currency) }] : []),
    ...(Number(invoice.loyaltyDiscount) ? [{ label: "Loyalty saving", value: "−" + printMoney(invoice.loyaltyDiscount, currency) }] : []),
    ...(Number(invoice.tax) ? [{ label: "Tax", value: printMoney(invoice.tax, currency) }] : []),
    { label: "Total", value: printMoney(invoice.total, currency), emphasis: true },
    // A cancelled transaction is not a collectible bill or proof of payment.
    ...(invoice.status !== "CANCELLED" ? [
      { label: "Paid", value: printMoney(invoice.paidAmount, currency) },
      { label: "Balance", value: printMoney(invoice.dueAmount, currency) }
    ] : [])
  ];
}
