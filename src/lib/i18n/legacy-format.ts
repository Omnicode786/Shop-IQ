/** Translate only the authored template, then interpolate untouched user/record values. */
export function formatLegacyCopy(t: (english: string) => string, template: string, ...values: unknown[]): string {
  return t(template).replace(/\{(\d+)\}/g, (match, index: string) => Number(index) < values.length ? String(values[Number(index)]) : match);
}

/** Known interface enums only. Unrecognised values (including merchant-defined categories) pass through verbatim. */
const enumLabels: Readonly<Record<string, string>> = {
  ACTIVE: "Active", INACTIVE: "Inactive", INVITED: "Invited", SUSPENDED: "Suspended", ARCHIVED: "Archived",
  DRAFT: "Draft", PAID: "Paid", UNPAID: "Unpaid", PARTIAL: "Partial", CANCELLED: "Cancelled",
  ORDERED: "Ordered", RECEIVED: "Received", VOIDED: "Voided", COMPLETED: "Completed",
  ADMIN: "Admin", MANAGER: "Manager", STAFF: "Staff",
  CASH: "Cash", JAZZCASH: "JazzCash", EASYPAISA: "EasyPaisa", CARD: "Card", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", OTHER: "Other",
  POS: "POS", LOYALTY: "Loyalty counter", B2B: "B2B / bulk", WALK_IN_LOYALTY: "Walk-in loyalty", FAMILY_MONTHLY: "Family monthly",
  OFFICE_PANTRY: "Office pantry", BULK_BUYER: "Bulk buyer", CUSTOMER_IN: "Customer receipt", SUPPLIER_OUT: "Supplier payout"
};
export function legacyEnumLabel(t: (s: string) => string, raw: string): string {
  return Object.hasOwn(enumLabels, raw) ? t(enumLabels[raw]) : raw;
}

/** Only metric-window labels produced by our data layer go here, never record values. */
export function metricWindowLabel(t: (s: string) => string, label: string): string {
  const prefix = "Latest active day, ";
  return label.startsWith(prefix) ? formatLegacyCopy(t, "Latest active day, {0}", label.slice(prefix.length)) : t(label);
}
