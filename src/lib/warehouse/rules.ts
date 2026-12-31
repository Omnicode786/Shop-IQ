export const FLOOR = "floor";
export const kinds = ["RECEIVE", "DISPATCH", "TRANSFER", "COUNT"] as const;
export type MoveKind = (typeof kinds)[number];
export class DeskError extends Error {
  constructor(message: string, readonly status: number = 400) { super(message); }
}
export function warehouseShop(type: string | null | undefined) { return type === "WAREHOUSE" || type === "WHOLESALE"; }
export function counterShop(type: string | null | undefined) {
  return !!type && ["KIRYANA", "RETAIL", "ELECTRONICS", "APPAREL", "WHOLESALE"].includes(type);
}
// Named holdings reserve part of a product's total, never a second stock book.
export function movementPlan(kind: MoveKind, qty: number, from: string, to: string, total: number, balances: Record<string, number>) {
  if (!Number.isInteger(qty) || qty < (kind === "COUNT" ? 0 : 1) || qty > 10000000) throw new DeskError("Enter a valid quantity.");
  const floor = total - Object.values(balances).reduce((a,b)=>a+b,0);
  if (floor < 0) throw new DeskError("Stock totals need reconciliation.",409);
  const available = (at: string) => at === FLOOR ? floor : balances[at] || 0;
  if (kind === "TRANSFER" && from === to) throw new DeskError("Choose two different locations.");
  const delta = kind === "COUNT" ? qty-available(from) : kind === "RECEIVE" ? qty : kind === "DISPATCH" ? -qty : 0;
  if ((kind === "DISPATCH" || kind === "TRANSFER") && available(from) < qty) throw new DeskError("Not enough stock in the selected location.",409);
  if (total+delta > 2147483647) throw new DeskError("This would exceed the stock limit.");
  const changes: Record<string,number> = {};
  const add = (at:string,n:number) => {if (at!==FLOOR && n!==0) changes[at]=(changes[at]||0)+n;};
  if (kind === "RECEIVE") add(to,qty);
  if (kind === "DISPATCH") add(from,-qty);
  if (kind === "TRANSFER") {add(from,-qty); add(to,qty);}
  if (kind === "COUNT") add(from,delta);
  return { changes, after:total+delta, delta };
}
export const pkr = (amount:number) => "Rs "+amount.toLocaleString("en-PK",{maximumFractionDigits:2});
