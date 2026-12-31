/** One business model per tenant, inherited by all staff and devices. */
export const BUSINESS_TYPES = ["RESTAURANT", "RETAIL", "KIRYANA", "WAREHOUSE", "WHOLESALE", "APPAREL", "ELECTRONICS"] as const;
export type BusinessType = typeof BUSINESS_TYPES[number];
export function isBusinessType(value: unknown): value is BusinessType {
  return typeof value === "string" && BUSINESS_TYPES.includes(value as BusinessType);
}
export function hasWarehouse(type: BusinessType | null) { return type === "WAREHOUSE" || type === "WHOLESALE"; }
export function hasRetailCounter(type: BusinessType | null) { return type !== null && type !== "WAREHOUSE" && type !== "RESTAURANT"; }
