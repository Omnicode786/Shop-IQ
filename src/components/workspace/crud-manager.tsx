"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { formatLegacyCopy, legacyEnumLabel } from "@/lib/i18n/legacy-format";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ComponentProps, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Edit3, Eye, Filter, Info, Plus, Search, ShieldAlert, Trash2, X } from "lucide-react";
import { ContactRound, MapPin, WalletCards, NotebookPen } from "lucide-react";
import { FormDisclosure } from "./form-disclosure";
import {useFormDialogFocus} from "./form-dialog-focus";
import { PrintLink } from "@/components/printing/print-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { captureModalOrigin, modalMotionStyle, ModalPortal, type ModalMotionOrigin } from "@/components/workspace/modal-portal";
import { WALK_IN_PAYMENT_REQUIRED_MESSAGE, walkInInvoiceHasDue } from "@/lib/invoice-rules";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

type Option = { label: string; value: string; meta?: Record<string, any> };
type Field = {
  key: string;
  label: string;
  type?: "text" | "number" | "email" | "password" | "textarea" | "select" | "checkbox";
  placeholder?: string;
  required?: boolean;
  defaultValue?: string | number;
  options?: Option[];
  hideOnEdit?: boolean;
  hideOnCreate?: boolean;
  readOnly?: boolean;
  span?: "full" | "half";
  min?: number;
  max?: number;
  step?: string | number;
  autoComplete?: string;
  showIf?: (form: Record<string, any>) => boolean;
  showWhen?: { key: string; equals?: any; truthy?: boolean };
};
type Column = { key: string; label: string; render?: (row: any) => ReactNode; className?: string };
type PaginationMeta = {
  page: number;
  pageSize: number;
  total: number;
  query?: string;
  status?: string;
  facet?: string;
  dateFrom?: string;
  dateTo?: string;
  sort?: string;
  order?: "asc" | "desc";
};
type FilterConfig = {
  statusKey?: string | null;
  statusOptions?: string[];
  facetKey?: string | null;
  facetLabel?: string;
  facetOptions?: string[];
  dateKey?: string | null;
  dateLabel?: string;
};
type Props = {
  title: string;
  description?: string;
  endpoint: string;
  rows: any[];
  fields: Field[];
  columns: Column[];
  canCreate?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  canUpdateRow?: (row: any) => boolean;
  canDeleteRow?: (row: any) => boolean;
  canUpdateRowKey?: string;
  canDeleteRowKey?: string;
  createLabel?: string;
  createAction?: ReactNode;
  deleteLabel?: string;
  deleteVerb?: string;
  emptyState?: string;
  submitShape?: "invoice" | "purchase";
  canViewDetails?: boolean;
  pagination?: PaginationMeta;
  filterConfig?: FilterConfig;
  displayMode?: "table" | "single-card";
};

const MODAL_EXIT_MS = 460;

function valueFor(row: any, key: string) {
  const value = row?.[key];
  if (value === null || value === undefined) return "";
  return value;
}

function isBlank(value: unknown) {
  return value === "" || value === null || value === undefined;
}

function defaultForm(fields: Field[], row?: any) {
  return fields.reduce<Record<string, any>>((acc, field) => {
    acc[field.key] = row ? valueFor(row, field.key) : field.defaultValue ?? "";
    return acc;
  }, {});
}

function normalizeBlank(field: Field, mode: "create" | "edit") {
  // Omit blank optional numbers so server defaults (pack size, reorder levels) remain authoritative.
  if (field.type === "number") return undefined;
  if (field.type === "password") return undefined;
  if (field.type === "select" && field.key.endsWith("Id")) return mode === "edit" ? null : undefined;
  if (field.type === "select") return undefined;
  return mode === "edit" && !field.required ? null : undefined;
}

function normalizeByFields(form: Record<string, any>, fields: Field[], mode: "create" | "edit") {
  const payload: Record<string, any> = {};
  for (const field of fields) {
    const value = form[field.key];
    const empty = isBlank(value);
    payload[field.key] = field.type === "number" ? (empty ? normalizeBlank(field, mode) : Number(value)) : empty ? normalizeBlank(field, mode) : value;
  }
  return payload;
}

function isNonNegativeNumberField(field: Field) {
  return field.type === "number" && /(amount|balance|cost|discount|limit|price|quantity|reorder|score|stock|tax|total)/i.test(field.key);
}

function inputModeFor(field: Field): "text" | "email" | "numeric" | "decimal" | "tel" | undefined {
  if (field.type === "email") return "email";
  if (field.key.toLowerCase().includes("phone")) return "tel";
  if (field.type === "number") return field.key.toLowerCase().includes("quantity") || field.key.toLowerCase().includes("stock") ? "numeric" : "decimal";
  return undefined;
}

function autoCompleteFor(field: Field) {
  if (field.autoComplete) return field.autoComplete;
  const key = field.key.toLowerCase();
  if (field.type === "password") return "new-password";
  if (field.type === "email" || key.includes("email")) return "email";
  if (key.includes("phone")) return "tel";
  if (key.includes("name")) return "name";
  if (key.includes("address")) return "street-address";
  return "off";
}

function validateForm(t: (s: string) => string, fields: Field[], form: Record<string, any>, mode: "create" | "edit", endpoint: string, submitShape?: Props["submitShape"]) {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = form[field.key];
    const empty = isBlank(value);
    if (field.required && empty) {
      errors[field.key] = formatLegacyCopy(t, "{0} is required.", field.label);
      continue;
    }
    if (empty) continue;
    if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim())) {
      errors[field.key] = t("Enter a valid email address.");
    }
    if (field.type === "password" && String(value).length > 0 && String(value).length < 8) {
      errors[field.key] = t("Password must be at least 8 characters.");
    }
    if (field.type === "number") {
      const numberValue = Number(value);
      if (!Number.isFinite(numberValue)) {
        errors[field.key] = formatLegacyCopy(t, "{0} must be a valid number.", field.label);
        continue;
      }
      const min = field.min ?? (isNonNegativeNumberField(field) ? 0 : undefined);
      if (min !== undefined && numberValue < min) errors[field.key] = formatLegacyCopy(t, "{0} must be {1}.", field.label, min === 0 ? t("zero or more") : formatLegacyCopy(t, "at least {0}", min));
      if (field.max !== undefined && numberValue > field.max) errors[field.key] = formatLegacyCopy(t, "{0} must be {1} or less.", field.label, field.max);
      if (field.key === "reliabilityScore" && (numberValue < 0 || numberValue > 100)) errors[field.key] = t("Reliability score must be between 0 and 100.");
      if ((field.key === "amount" || (mode === "create" && ["quantity", "unitCost"].includes(field.key))) && numberValue <= 0) {
        errors[field.key] = formatLegacyCopy(t, "{0} must be greater than zero.", field.label);
      }
    }
  }

  if (endpoint.includes("/payments")) {
    const direction = form.direction || "CUSTOMER_IN";
    const invoiceOption = fields.find((field) => field.key === "invoiceId")?.options?.find((option) => option.value === form.invoiceId);
    const invoiceMeta = invoiceOption?.meta;
    const purchaseOption = fields.find((field) => field.key === "purchaseId")?.options?.find((option) => option.value === form.purchaseId);
    const purchaseMeta = purchaseOption?.meta;
    if (direction === "CUSTOMER_IN" && !form.customerId && !form.invoiceId) {
      errors.customerId = t("Choose a customer or link an invoice.");
    }
    if (direction === "CUSTOMER_IN" && (form.supplierId || form.purchaseId)) {
      errors.direction = t("Customer payments cannot be linked to supplier purchases.");
    }
    if (direction === "SUPPLIER_OUT" && !form.purchaseId) {
      errors.purchaseId = t("Choose the purchase this supplier payment is settling.");
    }
    if (direction === "SUPPLIER_OUT" && (form.customerId || form.invoiceId)) {
      errors.direction = t("Supplier payments cannot be linked to customer invoices.");
    }
    if (form.invoiceId && invoiceMeta) {
      if (form.customerId && invoiceMeta.customerId && form.customerId !== invoiceMeta.customerId) {
        errors.customerId = t("The selected invoice controls the customer.");
      }
      if (mode === "create") {
        const remainingBalance = Number(invoiceMeta.remainingBalance || 0);
        const amount = Number(form.amount || 0);
        if (remainingBalance <= 0) errors.invoiceId = t("This invoice is already fully paid.");
        if (amount > remainingBalance) errors.amount = formatLegacyCopy(t, "Payment cannot exceed {0} remaining on this invoice.", moneyLabel(remainingBalance));
      }
    }
    if (form.purchaseId && purchaseMeta) {
      if (form.supplierId && purchaseMeta.supplierId && form.supplierId !== purchaseMeta.supplierId) {
        errors.supplierId = t("The selected purchase controls the supplier.");
      }
      if (mode === "create") {
        const remainingBalance = Number(purchaseMeta.remainingBalance || 0);
        const amount = Number(form.amount || 0);
        if (remainingBalance <= 0) errors.purchaseId = t("This purchase is already fully paid.");
        if (amount > remainingBalance) errors.amount = formatLegacyCopy(t, "Payment cannot exceed {0} remaining on this purchase.", moneyLabel(remainingBalance));
      }
    }
  }
  if (submitShape === "invoice" && mode === "create" && !form.productId) errors.productId = t("Choose a product for this invoice.");
  if (endpoint.includes("/invoices") && mode === "edit") {
    const customerId = form.customerId || null;
    const total = Number(form.total || 0);
    const paidAmount = Math.min(Number(form.paidAmount || 0), total);
    const status = form.status === "DRAFT" ? "DRAFT" : paidAmount >= total ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";
    if (walkInInvoiceHasDue(customerId, total, paidAmount, status)) {
      errors.paidAmount = t(WALK_IN_PAYMENT_REQUIRED_MESSAGE);
    }
  }
  if (submitShape === "purchase" && mode === "create" && !form.productId) errors.productId = t("Choose a product for this purchase.");
  if (submitShape === "purchase" && mode === "create" && !form.supplierId) errors.supplierId = t("Choose a supplier for this purchase.");
  return errors;
}

function issueMap(issues: any) {
  const fieldErrors = issues?.fieldErrors || {};
  return Object.fromEntries(
    Object.entries(fieldErrors)
      .map(([key, value]) => [key, Array.isArray(value) ? value.find(Boolean) : value])
      .filter(([, value]) => Boolean(value))
  ) as Record<string, string>;
}

function statusVariant(value: string): ComponentProps<typeof Badge>["variant"] {
  const normalized = value.toLowerCase();
  if (["active", "paid", "completed"].includes(normalized)) return "success";
  if (["partial", "draft", "pending"].includes(normalized)) return "warning";
  if (["cancelled", "archived", "inactive"].includes(normalized)) return "destructive";
  return "outline";
}

function cellContent(t: (s: string) => string, column: Column, row: any) {
  if (column.render) return column.render(row);
  const value = valueFor(row, column.key);
  if (!value) return "-";
  if (column.key.toLowerCase().includes("status")) {
    return <Badge variant={statusVariant(String(value))}>{legacyEnumLabel(t, String(value))}</Badge>;
  }
  if (["role", "method", "customerTypeDisplay", "channelDisplay"].includes(column.key)) return legacyEnumLabel(t, String(value));
  return String(value);
}

function isNumericColumn(key: string) {
  return /(amount|balance|cost|discount|due|limit|paid|payable|price|quantity|reorder|revenue|score|stock|tax|total|value|qty|sold|count)$/i.test(key);
}

function isDateLikeKey(key: string) {
  return /(date|createdAt|updatedAt|paidAt|visitAt|joiningDate)$/i.test(key);
}

function rowDateValue(row: any, key?: string | null) {
  if (!key) return null;
  const value = row?.[key];
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfLocalDay(value: string) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function endOfLocalDay(value: string) {
  if (!value) return null;
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function distinctValues(rows: any[], key?: string | null) {
  if (!key) return [];
  return Array.from(new Set(rows.map((row) => valueFor(row, key)).filter((value) => !isBlank(value)).map(String))).sort((a, b) => a.localeCompare(b));
}

function rowLabel(t: (s: string) => string, row: any) {
  return row.name || row.invoiceNo || row.purchaseNo || row.paymentNo || row.email || t("this record");
}

function entityLabel(title: string, createLabel: string) {
  const cleanCreate = createLabel.replace(/^(add|create|new)\s+/i, "").trim();
  if (cleanCreate) return cleanCreate.charAt(0).toUpperCase() + cleanCreate.slice(1);
  const cleanTitle = title.replace(/\s+/g, " ").trim();
  return cleanTitle.endsWith("s") ? cleanTitle.slice(0, -1) : cleanTitle || "Record";
}

function prettifyKey(key: string) {
  return key
    .replace(/Display$/, "")
    .replace(/([A-Z])/g, " $1")
    .replace(/\b\w/g, (match) => match.toUpperCase())
    .trim();
}

function formatDetailValue(value: unknown): string {
  if (isBlank(value)) return "-";
  if (value instanceof Date) return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(value);
  if (typeof value === "string") {
    const maybeDate = /^\d{4}-\d{2}-\d{2}T/.test(value) ? new Date(value) : null;
    if (maybeDate && !Number.isNaN(maybeDate.getTime())) return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(maybeDate);
    return value;
  }
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (Array.isArray(value)) return `${value.length.toLocaleString()} linked ${value.length === 1 ? "record" : "records"}`;
  if (typeof value === "object") {
    const record = value as Record<string, any>;
    return record.name || record.invoiceNo || record.purchaseNo || record.email || record.id || JSON.stringify(record);
  }
  return String(value);
}

function detailItems(row: any, fields: Field[], columns: Column[]) {
  const seen = new Set<string>();
  const keys = [
    ...columns.map((column) => ({ key: column.key, label: column.label })),
    ...fields.filter((field) => field.type !== "password").map((field) => ({ key: field.key, label: field.label })),
    ...["status", "createdAt", "updatedAt", "notes"].map((key) => ({ key, label: prettifyKey(key) }))
  ];

  return keys
    .filter((item) => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return row && Object.prototype.hasOwnProperty.call(row, item.key);
    })
    .map((item) => ({ ...item, value: formatDetailValue(row[item.key]) }));
}

function moneyLabel(value: unknown) {
  return `PKR ${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

type InvoiceDetailLine = {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  total: number;
};

function invoiceLineRows(invoice: any): InvoiceDetailLine[] {
  const items = Array.isArray(invoice?.items) ? invoice.items : [];
  const grossTotal = items.reduce((sum: number, item: any) => sum + Number(item.total || 0), 0) || Number(invoice?.subtotal || 0) || 1;
  const discountTotal = Number(invoice?.discount || 0) + Number(invoice?.loyaltyDiscount || 0);
  const taxTotal = Number(invoice?.tax || 0);

  return items.map((item: any) => {
    const lineBase = Number(item.total || 0);
    const share = lineBase > 0 ? lineBase / grossTotal : 0;
    const lineDiscount = discountTotal > 0 ? discountTotal * share : 0;
    const lineTax = taxTotal > 0 ? taxTotal * share : 0;
    return {
      id: item.id,
      productName: item.product?.name || item.productName || "Product",
      quantity: Number(item.quantity || 0),
      unitPrice: Number(item.unitPrice || 0),
      discount: lineDiscount,
      tax: lineTax,
      total: Math.max(lineBase - lineDiscount + lineTax, 0)
    };
  });
}

function InvoiceDetailBreakdown({ invoice }: { invoice: any }) {
  const { t } = useDisplayLanguage();
  const rows = invoiceLineRows(invoice);
  if (!rows.length) return null;
  const discountTotal = Number(invoice.discount || 0) + Number(invoice.loyaltyDiscount || 0);

  return (
    <div className="invoice-detail-section">
      <div className="invoice-detail-header">
        <div>
          <span>{t("Purchased items")}</span>
          <strong>{rows.length.toLocaleString()} {rows.length === 1 ? t("product") : t("products")}</strong>
        </div>
        {discountTotal > 0 || Number(invoice.tax || 0) > 0 ? <p>{t("Invoice discount and tax are distributed across item lines.")}</p> : null}
      </div>
      <div className="invoice-detail-table-wrap">
        <table className="invoice-detail-table">
          <thead>
            <tr>
              <th>{t("Product")}</th>
              <th>{t("Qty")}</th>
              <th>{t("Unit price")}</th>
              <th>{t("Discount")}</th>
              <th>{t("Tax")}</th>
              <th>{t("Line total")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id}>
                <td>{item.productName}</td>
                <td>{item.quantity.toLocaleString()}</td>
                <td>{moneyLabel(item.unitPrice)}</td>
                <td>{item.discount > 0 ? moneyLabel(item.discount) : "-"}</td>
                <td>{item.tax > 0 ? moneyLabel(item.tax) : "-"}</td>
                <td>{moneyLabel(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="invoice-detail-totals">
        <div><span>{t("Subtotal")}</span><strong>{moneyLabel(invoice.subtotal)}</strong></div>
        <div><span>{t("Discount")}</span><strong>{discountTotal > 0 ? moneyLabel(discountTotal) : "-"}</strong></div>
        <div><span>{t("Tax")}</span><strong>{Number(invoice.tax || 0) > 0 ? moneyLabel(invoice.tax) : "-"}</strong></div>
        <div><span>{t("Paid amount")}</span><strong>{moneyLabel(invoice.paidAmount)}</strong></div>
        <div><span>{t("Remaining balance")}</span><strong>{moneyLabel(invoice.dueAmount)}</strong></div>
        <div><span>{t("Grand total")}</span><strong>{moneyLabel(invoice.total)}</strong></div>
        <div><span>{t("Payment status")}</span><Badge variant={statusVariant(String(invoice.status || "UNPAID"))}>{legacyEnumLabel(t, String(invoice.status || "UNPAID"))}</Badge></div>
      </div>
    </div>
  );
}

function PaymentInvoiceContext({ meta }: { meta: Record<string, any> }) {
  const { t } = useDisplayLanguage();
  return (
    <div className="payment-invoice-context">
      <div className="payment-invoice-context-heading">
        <span>{t("Invoice context")}</span>
        <strong>{meta.invoiceNo || t("Selected invoice")}</strong>
      </div>
      <div className="payment-invoice-context-grid">
        <div><span>{t("Customer")}</span><strong>{meta.customerName || t("Walk-in")}</strong></div>
        <div><span>{t("Invoice total")}</span><strong>{moneyLabel(meta.total)}</strong></div>
        <div><span>{t("Already paid")}</span><strong>{moneyLabel(meta.paidAmount)}</strong></div>
        <div><span>{t("Remaining balance")}</span><strong>{moneyLabel(meta.remainingBalance)}</strong></div>
        <div><span>{t("Status")}</span><Badge variant={statusVariant(String(meta.status || "UNPAID"))}>{legacyEnumLabel(t, String(meta.status || "UNPAID"))}</Badge></div>
        <div className="payment-invoice-context-products"><span>{t("Products")}</span><strong>{meta.itemsSummary || t("No item summary available")}</strong></div>
      </div>
    </div>
  );
}

export function CrudManager({
  title,
  description,
  endpoint,
  rows,
  fields,
  columns,
  canCreate,
  canUpdate,
  canDelete,
  canUpdateRow,
  canDeleteRow,
  canUpdateRowKey,
  canDeleteRowKey,
  createLabel = "Add record",
  createAction,
  deleteLabel = "Delete",
  deleteVerb = deleteLabel,
  emptyState = "No records found.",
  submitShape,
  canViewDetails = true,
  pagination,
  filterConfig,
  displayMode = "table"
}: Props) {
  const { t } = useDisplayLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const serverPaged = Boolean(pagination);
  const [mode, setMode] = useState<"closed" | "create" | "edit">("closed");
  const [showOptional, setShowOptional] = useState(false);
  const [activeRow, setActiveRow] = useState<any>(null);
  const [detailRow, setDetailRow] = useState<any>(null);
  const [deleteRow, setDeleteRow] = useState<any>(null);
  const [modalOrigin, setModalOrigin] = useState<ModalMotionOrigin | null>(null);
  const [modalClosing, setModalClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const originElementRef = useRef<Element | null>(null);
  const closeDialogRef = useRef<() => void>(() => {});
  const [form, setForm] = useState<Record<string, any>>(defaultForm(fields));
  const [query, setQuery] = useState(pagination?.query ?? "");
  const [statusFilter, setStatusFilter] = useState(pagination?.status || "all");
  const [facetFilter, setFacetFilter] = useState(pagination?.facet || "all");
  const [dateFrom, setDateFrom] = useState(pagination?.dateFrom ?? "");
  const [dateTo, setDateTo] = useState(pagination?.dateTo ?? "");
  const [page, setPage] = useState(pagination?.page ?? 1);
  const [pageSize, setPageSize] = useState(pagination?.pageSize ?? 10);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const dialogOpen = mode !== "closed" || Boolean(detailRow) || Boolean(deleteRow);
  const showInvoiceBreakdown = Boolean(detailRow?.invoiceNo && Array.isArray(detailRow?.items));
  const selectedPaymentInvoice = useMemo(() => {
    if (!endpoint.includes("/payments") || mode === "closed" || !form.invoiceId) return null;
    return fields.find((field) => field.key === "invoiceId")?.options?.find((option) => option.value === form.invoiceId)?.meta || null;
  }, [endpoint, fields, form.invoiceId, mode]);
  const singleCardMode = displayMode === "single-card";
  const activeFields = useMemo(() => fields.filter((field) => (mode === "edit" ? !field.hideOnEdit : !field.hideOnCreate)), [fields, mode]);
  // Keep required fields visible. Secondary identifiers and logistics remain editable on demand.
  const quickProduct = endpoint === "/api/products" && mode === "create";
  const basicProductKeys = new Set(["name", "salePrice", "costPrice", "stockQty", "unit"]);
  const visibleFormFields = quickProduct && !showOptional ? activeFields.filter(f => f.required || basicProductKeys.has(f.key)) : activeFields;
  const customerForm = endpoint === "/api/customers";
  const formPanelRef = useRef<HTMLDivElement>(null);
  useFormDialogFocus(customerForm && dialogOpen, formPanelRef, originElementRef);
  const customerExtras = [
    {title:t("Contact details","Contact details"), icon:ContactRound, keys:["phone","whatsapp","email"]},
    {title:t("Address","Pata"), icon:MapPin, keys:["address","area","city"]},
    {title:t("Account and loyalty","Account aur rewards"), icon:WalletCards, keys:["customerType","loyaltyCardNo","loyaltyPoints","preferredPaymentMethod","creditLimit","balance","openingBalance","balanceAdjustment","balanceAdjustmentReason","balanceAdjustmentNote","status"]},
    {title:t("Notes","Notes"), icon:NotebookPen, keys:["notes"]},
  ];
  // A new required field must never disappear in an optional group.
  const customerExtraKeys = new Set(customerExtras.flatMap(group => group.keys));
  const detailList = useMemo(() => detailRow ? detailItems(detailRow, fields, columns) : [], [columns, detailRow, fields]);
  const hasActionColumn = canViewDetails || canUpdate || canDelete;
  const derivedStatusKey = useMemo(() => {
    const columnKey = columns.find((column) => /status/i.test(column.key))?.key;
    if (columnKey && rows.some((row) => !isBlank(valueFor(row, columnKey)))) return columnKey;
    return rows.some((row) => !isBlank(row?.status)) ? "status" : null;
  }, [columns, rows]);
  const statusKey = filterConfig?.statusKey === undefined ? derivedStatusKey : filterConfig.statusKey;
  const statusOptions = useMemo(() => filterConfig?.statusOptions?.length ? filterConfig.statusOptions : distinctValues(rows, statusKey), [filterConfig?.statusOptions, rows, statusKey]);
  const derivedDateKey = useMemo(() => {
    const candidates = [
      "invoiceDate",
      "purchaseDate",
      "paidAt",
      "joiningDate",
      "lastVisitAt",
      "createdAt",
      "updatedAt",
      ...columns.map((column) => column.key).filter((key) => !/display$/i.test(key))
    ];
    return candidates.find((key) => isDateLikeKey(key) && rows.some((row) => rowDateValue(row, key))) || null;
  }, [columns, rows]);
  const dateKey = filterConfig?.dateKey === undefined ? derivedDateKey : filterConfig.dateKey;
  const dateLabel = filterConfig?.dateLabel || columns.find((column) => column.key === dateKey)?.label || (dateKey ? t(prettifyKey(dateKey)) : t("Date"));
  const derivedFacetKey = useMemo(() => {
    const candidates = ["direction", "role", "categoryDisplay", "supplierDisplay", "customerDisplay", "type", "channel", "city", "area"];
    return candidates.find((key) => {
      if (key === statusKey) return false;
      const values = distinctValues(rows, key);
      return values.length > 1 && values.length <= 12;
    }) || null;
  }, [rows, statusKey]);
  const facetKey = filterConfig?.facetKey === undefined ? derivedFacetKey : filterConfig.facetKey;
  const facetLabel = filterConfig?.facetLabel || columns.find((column) => column.key === facetKey)?.label || (facetKey ? t(prettifyKey(facetKey)) : t("Filter"));
  const facetOptions = useMemo(() => filterConfig?.facetOptions?.length ? filterConfig.facetOptions : distinctValues(rows, facetKey), [facetKey, filterConfig?.facetOptions, rows]);
  const detailCanUpdate = Boolean(
    detailRow &&
    canUpdate &&
    (canUpdateRow ? canUpdateRow(detailRow) : canUpdateRowKey ? Boolean(detailRow[canUpdateRowKey]) : true)
  );
  const filteredRows = useMemo(() => {
    if (serverPaged) return rows;
    const normalized = query.trim().toLowerCase();
    const from = startOfLocalDay(dateFrom);
    const to = endOfLocalDay(dateTo);

    return rows.filter((row) => {
      const matchesQuery = !normalized || columns.some((column) => String(valueFor(row, column.key)).toLowerCase().includes(normalized));
      const matchesStatus = statusFilter === "all" || String(valueFor(row, statusKey || "")) === statusFilter;
      const matchesFacet = facetFilter === "all" || String(valueFor(row, facetKey || "")) === facetFilter;
      const rowDate = rowDateValue(row, dateKey);
      const matchesFrom = !from || Boolean(rowDate && rowDate >= from);
      const matchesTo = !to || Boolean(rowDate && rowDate <= to);

      return matchesQuery && matchesStatus && matchesFacet && matchesFrom && matchesTo;
    });
  }, [columns, dateFrom, dateKey, dateTo, facetFilter, facetKey, query, rows, serverPaged, statusFilter, statusKey]);
  const hasActiveFilters = Boolean(query.trim() || statusFilter !== "all" || facetFilter !== "all" || dateFrom || dateTo);
  const currentPage = serverPaged ? pagination?.page || 1 : page;
  const currentPageSize = serverPaged ? pagination?.pageSize || pageSize : pageSize;
  const totalRecords = serverPaged ? pagination?.total || 0 : filteredRows.length;
  const totalPages = currentPageSize === 0 ? 1 : Math.max(1, Math.ceil(totalRecords / currentPageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = currentPageSize === 0 ? 0 : (safePage - 1) * currentPageSize;
  const pageRows = serverPaged ? rows : currentPageSize === 0 ? filteredRows : filteredRows.slice(pageStart, pageStart + currentPageSize);
  const visibleStart = totalRecords ? pageStart + 1 : 0;
  const visibleEnd = serverPaged ? Math.min(pageStart + rows.length, totalRecords) : currentPageSize === 0 ? totalRecords : Math.min(pageStart + currentPageSize, totalRecords);
  const updateServerParams = useCallback((updates: Record<string, string | number | null | undefined>) => {
    if (!serverPaged) return;
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      const normalized = value === null || value === undefined ? "" : String(value);
      if (!normalized || normalized === "all") {
        params.delete(key);
      } else {
        params.set(key, normalized);
      }
    }
    const next = params.toString();
    startTransition(() => {
      router.push(next ? `${pathname}?${next}` : pathname, { scroll: false });
    });
  }, [pathname, router, searchParams, serverPaged, startTransition]);

  useEffect(() => {
    if (!serverPaged) return;
    setQuery(pagination?.query ?? "");
    setStatusFilter(pagination?.status || "all");
    setFacetFilter(pagination?.facet || "all");
    setDateFrom(pagination?.dateFrom ?? "");
    setDateTo(pagination?.dateTo ?? "");
    setPage(pagination?.page ?? 1);
    setPageSize(pagination?.pageSize ?? 10);
  }, [pagination?.dateFrom, pagination?.dateTo, pagination?.facet, pagination?.page, pagination?.pageSize, pagination?.query, pagination?.status, serverPaged]);

  useEffect(() => {
    if (!serverPaged) return;
    const handle = window.setTimeout(() => {
      const currentQuery = searchParams.get("q") || "";
      if (query.trim() !== currentQuery) updateServerParams({ q: query.trim(), page: "1" });
    }, 360);
    return () => window.clearTimeout(handle);
  }, [query, searchParams, serverPaged, updateServerParams]);

  useEffect(() => {
    if (serverPaged) return;
    setPage(1);
  }, [dateFrom, dateTo, facetFilter, pageSize, query, serverPaged, statusFilter]);

  useEffect(() => {
    if (serverPaged) return;
    if (page > totalPages) setPage(totalPages);
  }, [page, serverPaged, totalPages]);

  useEffect(() => {
    if (!dialogOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [dialogOpen]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  function modalOriginFromEvent(event?: MouseEvent<HTMLElement>) {
    originElementRef.current = event?.currentTarget || null;
    return captureModalOrigin(event?.currentTarget);
  }

  function liveModalOrigin() {
    const element = originElementRef.current;
    if (!element?.isConnected) return null;
    const rect = element.getBoundingClientRect();
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth;
    return visible ? captureModalOrigin(element) : null;
  }

  function clearCloseTimer() {
    if (!closeTimer.current) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function finishDialogClose({ clearMessage = false } = {}) {
    clearCloseTimer();
    setModalOrigin(liveModalOrigin());
    setModalClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setMode("closed");
      setActiveRow(null);
      setDetailRow(null);
      setDeleteRow(null);
      setFieldErrors({});
      if (clearMessage) setMessage(null);
      setModalClosing(false);
      closeTimer.current = null;
    }, MODAL_EXIT_MS);
  }

  function openCreate(event?: MouseEvent<HTMLElement>) {
    clearCloseTimer();
    setModalOrigin(modalOriginFromEvent(event));
    setModalClosing(false);
    setActiveRow(null);
    setDetailRow(null);
    setDeleteRow(null);
    setForm(defaultForm(fields));
    setMessage(null);
    setFieldErrors({});
    setShowOptional(false);
    setMode("create");
  }

  function openEdit(row: any, event?: MouseEvent<HTMLElement>) {
    clearCloseTimer();
    if (event) setModalOrigin(modalOriginFromEvent(event));
    setModalClosing(false);
    setActiveRow(row);
    setDetailRow(null);
    setDeleteRow(null);
    setForm(defaultForm(fields, row));
    setMessage(null);
    setFieldErrors({});
    setShowOptional(true);
    setMode("edit");
  }

  function openDetails(row: any, event?: MouseEvent<HTMLElement>) {
    clearCloseTimer();
    setModalOrigin(modalOriginFromEvent(event));
    setModalClosing(false);
    setActiveRow(row);
    setDetailRow(row);
    setDeleteRow(null);
    setMessage(null);
    setMode("closed");
  }

  function closeForm() {
    setMode("closed");
    setFieldErrors({});
  }

  function closeDialog() {
    if (loading) return;
    finishDialogClose({ clearMessage: true });
  }
  closeDialogRef.current = closeDialog;

  useEffect(() => {
    if (!dialogOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || modalClosing) return;
      event.preventDefault();
      closeDialogRef.current();
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [dialogOpen, modalClosing]);

  function updateField(key: string, value: unknown) {
    setForm((current) => {
      if (endpoint.includes("/payments") && key === "invoiceId") {
        const invoiceOption = fields.find((field) => field.key === "invoiceId")?.options?.find((option) => option.value === value);
        const meta = invoiceOption?.meta;
        if (!value) return { ...current, invoiceId: "", customerId: "" };
        return {
          ...current,
          invoiceId: value,
          direction: "CUSTOMER_IN",
          customerId: meta?.customerId || "",
          amount: mode === "create" && Number(meta?.remainingBalance || 0) > 0 ? meta?.remainingBalance : current.amount,
          reference: current.reference || meta?.invoiceNo || ""
        };
      }
      return { ...current, [key]: value };
    });
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "closed") return;
    const validationErrors = validateForm(t, activeFields, form, mode, endpoint, submitShape);
    if (Object.keys(validationErrors).length) {
      setShowOptional(true);
      setFieldErrors(validationErrors);
      setMessage(t("Please fix the highlighted fields before saving."));
      toast.warning(t("Please fix the highlighted fields before saving."));
      const firstKey = Object.keys(validationErrors)[0];
      window.setTimeout(() => (document.getElementsByName(firstKey)[0] as HTMLElement | undefined)?.focus(), 0);
      return;
    }

    if (form.salePrice !== undefined && form.costPrice !== undefined) {
      if (Number(form.salePrice) < Number(form.costPrice)) {
        toast.warning(t("Warning: Sale price is set lower than cost price."));
      }
    }

    setLoading(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const method = mode === "edit" ? "PATCH" : "POST";
      const url = mode === "edit" ? `${endpoint}/${activeRow.id}` : endpoint;
      const basePayload = normalizeByFields(form, activeFields, mode);
      const payload =
        submitShape === "invoice" && mode === "create"
          ? {
              invoiceNo: basePayload.invoiceNo,
              customerId: basePayload.customerId,
              discount: basePayload.discount,
              tax: basePayload.tax,
              loyaltyDiscount: basePayload.loyaltyDiscount,
              paidAmount: basePayload.paidAmount,
              paymentMethod: basePayload.paymentMethod || "CASH",
              cashierCounter: basePayload.cashierCounter,
              channel: basePayload.channel,
              promoCode: basePayload.promoCode,
              receiptNo: basePayload.receiptNo,
              notes: basePayload.notes,
              items: [{ productId: basePayload.productId, quantity: basePayload.quantity || 1, ...(basePayload.unitPrice ? { unitPrice: basePayload.unitPrice } : {}) }]
            }
          : submitShape === "purchase" && mode === "create"
            ? {
                purchaseNo: basePayload.purchaseNo,
                supplierId: basePayload.supplierId,
                paidAmount: basePayload.paidAmount,
                notes: basePayload.notes,
                items: [{ productId: basePayload.productId, quantity: basePayload.quantity || 1, unitCost: basePayload.unitCost }]
              }
            : basePayload;
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const nextFieldErrors = issueMap(data.issues);
        if (Object.keys(nextFieldErrors).length) setFieldErrors(nextFieldErrors);
        const firstIssue = Object.values(nextFieldErrors).find(Boolean);
        throw new Error(t(firstIssue || data.error || "Request failed."));
      }
      toast.success(t(mode === "edit" ? "Record updated." : "Record saved."));
      finishDialogClose({ clearMessage: true });
      router.refresh();
    } catch (error: any) {
      const errorMessage = error?.message || t("Something went wrong.");
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  }

  function requestDelete(row: any, event?: MouseEvent<HTMLElement>) {
    clearCloseTimer();
    setModalOrigin(modalOriginFromEvent(event));
    setModalClosing(false);
    setMode("closed");
    setDetailRow(null);
    setDeleteRow(row);
    setMessage(null);
  }

  async function confirmDelete(row: any) {
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`${endpoint}/${row.id}`, { method: "DELETE", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || t("Request failed."));
      toast.success(t("Record updated."));
      finishDialogClose({ clearMessage: true });
      router.refresh();
    } catch (error: any) {
      const errorMessage = error?.message || t("Delete failed.");
      setMessage(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setFacetFilter("all");
    setDateFrom("");
    setDateTo("");
    setPage(1);
    if (serverPaged) {
      updateServerParams({ q: null, status: null, facet: null, dateFrom: null, dateTo: null, page: "1" });
    }
  }

  const renderFormField = (field: Field) => {
                        const error = fieldErrors[field.key] ? t(fieldErrors[field.key]) : undefined;
                        const min = field.min ?? (isNonNegativeNumberField(field) ? 0 : undefined);
                        const fieldLockedByInvoice = endpoint.includes("/payments") && field.key === "customerId" && Boolean(form.invoiceId);

                        if (field.showIf && !field.showIf(form)) return null;
                        if (field.showWhen) {
                          const currentValue = form[field.showWhen.key];
                          const isVisible = field.showWhen.truthy
                            ? Boolean(currentValue)
                            : field.showWhen.equals === undefined
                              ? Boolean(currentValue)
                              : currentValue === field.showWhen.equals;
                          if (!isVisible) return null;
                        }

                        return (
                          <label
                            key={field.key}
                            data-invalid={Boolean(error) || undefined}
                            className={cn("crud-field", customerForm ? (field.span || field.key === "name") && "sq-form-span-full" : cn(field.span === "full" && "sm:col-span-2 xl:col-span-3",field.span === "half" && "xl:col-span-2"))}
                          >
                            <span className="crud-field-label">
                              {field.label}
                              {field.required ? <i aria-hidden="true">*</i> : null}
                            </span>
                            {field.type === "textarea" ? (
                              <Textarea
                                name={field.key}
                                value={form[field.key] ?? ""}
                                onChange={(event) => updateField(field.key, event.target.value)}
                                placeholder={field.placeholder}
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? `${field.key}-error` : undefined}
                                autoComplete={autoCompleteFor(field)}
                                readOnly={field.readOnly}
                              />
                            ) : field.type === "select" ? (
                              <select
                                name={field.key}
                                value={form[field.key] ?? ""}
                                onChange={(event) => updateField(field.key, event.target.value)}
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? `${field.key}-error` : undefined}
                                className="form-select"
                                disabled={fieldLockedByInvoice || field.readOnly}
                              >
                                <option value="">{endpoint.includes("/invoices") && field.key === "customerId" ? t("Walk-in customer (paid on spot)") : formatLegacyCopy(t, "Select {0}", field.label)}</option>
                                {field.options?.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            ) : field.type === "checkbox" ? (
                              <div className="flex h-10 items-center">
                                <input
                                  type="checkbox"
                                  name={field.key}
                                  checked={Boolean(form[field.key])}
                                  onChange={(event) => updateField(field.key, event.target.checked)}
                                  disabled={field.readOnly}
                                  className="size-5 rounded border-input bg-background accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                />
                              </div>
                            ) : (
                              <Input
                                name={field.key}
                                type={field.type || "text"}
                                value={form[field.key] ?? ""}
                                onChange={(event) => updateField(field.key, event.target.value)}
                                placeholder={field.placeholder}
                                aria-invalid={Boolean(error)}
                                aria-describedby={error ? `${field.key}-error` : undefined}
                                min={min}
                                max={field.max}
                                step={field.step ?? (field.type === "number" ? "any" : undefined)}
                                inputMode={inputModeFor(field)}
                                autoComplete={autoCompleteFor(field)}
                                readOnly={field.readOnly}
                              />
                            )}
                            {error ? <span id={`${field.key}-error`} className="crud-field-error">{error}</span> : null}
                            {fieldLockedByInvoice ? <span className="text-xs leading-5 text-muted-foreground">{t("Invoice-linked payments use the invoice customer automatically.")}</span> : null}
                          </label>
                        );
                      };
  return (
    <Card className="crud-card overflow-hidden">
      <CardHeader className="crud-header">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{totalRecords.toLocaleString()} {t("records")}</Badge>
              {canCreate || canUpdate || canDelete ? <Badge variant="success">{t("Role enabled")}</Badge> : <Badge variant="outline">{t("Read only")}</Badge>}
            </div>
            <CardTitle className="text-xl tracking-normal">{title}</CardTitle>
            {description ? <CardDescription className="max-w-3xl">{description}</CardDescription> : null}
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row xl:w-auto">
            {canCreate ? (
              createAction ?? (
                <Button onClick={(event) => openCreate(event)} className="shrink-0">
                  <Plus className="size-4" />
                  {t(createLabel)}
                </Button>
              )
            ) : canUpdate || canDelete ? (
              <Badge variant="secondary" className="min-h-10 px-4">{t("Existing records only")}</Badge>
            ) : (
              <Badge variant="outline" className="min-h-10 px-4">
                <ShieldAlert className="size-3.5" /> {t("Read-only for your role")}</Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {!singleCardMode ? (
        <div className="crud-table-toolbar">
          <div className="crud-search-box">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 pl-10" placeholder={formatLegacyCopy(t, "Search by name, number, status or {0}...", title.toLowerCase())} />
          </div>
          <div className="crud-filter-row" aria-label={formatLegacyCopy(t, "{0} filters", title)}>
            {statusOptions.length > 1 ? (
              <label className="crud-filter-control">
                <span>{t("Status")}</span>
                <select
                  className="form-select"
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value);
                    if (serverPaged) updateServerParams({ status: event.target.value, page: "1" });
                  }}
                >
                  <option value="all">{t("All statuses")}</option>
                  {statusOptions.map((option) => <option key={option} value={option}>{legacyEnumLabel(t, option)}</option>)}
                </select>
              </label>
            ) : null}
            {facetKey && facetOptions.length > 1 ? (
              <label className="crud-filter-control">
                <span>{facetLabel}</span>
                <select
                  className="form-select"
                  value={facetFilter}
                  onChange={(event) => {
                    setFacetFilter(event.target.value);
                    if (serverPaged) updateServerParams({ facet: event.target.value, page: "1" });
                  }}
                >
                  <option value="all">{t("All")} {facetLabel.toLowerCase()}</option>
                  {facetOptions.map((option) => <option key={option} value={option}>{["role","method","customerTypeDisplay","channelDisplay"].includes(facetKey) ? legacyEnumLabel(t, option) : option}</option>)}
                </select>
              </label>
            ) : null}
            {dateKey ? (
              <>
                <label className="crud-filter-control">
                  <span>{dateLabel} {t("from")}</span>
                  <Input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => {
                      setDateFrom(event.target.value);
                      if (serverPaged) updateServerParams({ dateFrom: event.target.value, page: "1" });
                    }}
                  />
                </label>
                <label className="crud-filter-control">
                  <span>{dateLabel} {t("to")}</span>
                  <Input
                    type="date"
                    value={dateTo}
                    onChange={(event) => {
                      setDateTo(event.target.value);
                      if (serverPaged) updateServerParams({ dateTo: event.target.value, page: "1" });
                    }}
                  />
                </label>
              </>
            ) : null}
            <label className="crud-filter-control crud-limit-control">
              <span>{t("Rows")}</span>
              <select
                className="form-select"
                value={String(currentPageSize)}
                onChange={(event) => {
                  const nextSize = Number(event.target.value);
                  setPageSize(nextSize);
                  if (serverPaged) updateServerParams({ pageSize: nextSize, page: "1" });
                }}
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
                {!serverPaged ? <option value="0">{t("All")}</option> : null}
              </select>
            </label>
            {hasActiveFilters ? (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters} className="crud-reset-filter">
                <Filter className="size-3.5" />{t("Reset")}</Button>
            ) : null}
          </div>
        </div>
        ) : null}
        {message && !dialogOpen ? <div className="status-message mx-4 mt-4 border-destructive/20 bg-destructive/10 text-destructive sm:mx-5">{message}</div> : null}
      {dialogOpen ? (
        <ModalPortal>
          <div className="crud-modal-layer" data-state={modalClosing ? "closing" : "open"} role="presentation">
            <button type="button" className="crud-modal-backdrop" data-state={modalClosing ? "closing" : "open"} aria-label={t("Close dialog")} onClick={closeDialog} />
            <div
              ref={formPanelRef}
              className={cn("crud-modal motion-modal", customerForm && mode !== "closed" && "focused-entry", mode === "closed" && detailRow && "crud-modal-details", showInvoiceBreakdown && "crud-modal-invoice-details", deleteRow && "crud-modal-confirm")}
              data-state={modalClosing ? "closing" : "open"}
              style={modalMotionStyle(modalOrigin)}
              role="dialog"
              aria-modal="true"
              aria-labelledby="crud-modal-title"
            >
              {mode !== "closed" ? (
                <form onSubmit={submit} noValidate>
                  <div className="crud-modal-heading">
                    <div className="min-w-0">
                      <p id="crud-modal-title" className="text-lg font-semibold tracking-normal break-words">{mode === "edit" ? formatLegacyCopy(t, "Update {0}", rowLabel(t, activeRow)) : t(createLabel)}</p>
                      <p className="mt-1 text-sm leading-6 text-muted-foreground">{customerForm ? t("Only a name is required.","Sirf naam zaroori hai.") : quickProduct ? t("Start with the item, prices and quantity.") : t("Fill in the required fields.")}</p>
                    </div>
                    <Button type="button" variant="outline" size="icon" onClick={closeDialog} title={t("Close form")}>
                      <X className="size-4" />
                    </Button>
                  </div>
                  {message ? <div role="alert" className="status-message mx-5 mt-4 border-destructive/20 bg-destructive/10 text-destructive">{message}</div> : null}
                  <div className="crud-modal-body">
                    <div className={cn("grid gap-3", customerForm ? "sq-form-essential" : "sm:grid-cols-2 xl:grid-cols-3")}>
                      {(customerForm ? activeFields.filter(f => f.required || !customerExtraKeys.has(f.key)) : visibleFormFields).map(renderFormField)}
                    </div>
                    {customerForm && <div className="sq-form-options">
                      <h3 className="sq-form-options-heading">{t("Optional details","Izafi tafseel")}</h3>
                      {customerExtras.map(group => {
                        const optional = activeFields.filter(f => !f.required && group.keys.includes(f.key));
                        if (!optional.length) return null;
                        const hasSaved = mode === "edit" && optional.some(f => {
                          const v = activeRow?.[f.key];
                          if (isBlank(v) || (f.type === "number" && Number(v) === 0)) return false;
                          if (f.key === "status" && v === "ACTIVE" || f.key === "customerType" && v === "WALK_IN_LOYALTY") return false;
                          return true;
                        });
                        return <FormDisclosure key={group.keys[0]} title={group.title} icon={group.icon}
                          defaultOpen={hasSaved} revealError={optional.some(f => Boolean(fieldErrors[f.key]))}>
                          {optional.map(renderFormField)}
                        </FormDisclosure>;
                      })}
                    </div>}
                    {quickProduct ? <button type="button" className="mt-4 min-h-11 text-sm font-semibold text-primary underline underline-offset-4" aria-expanded={showOptional} onClick={() => setShowOptional(value => !value)}>{showOptional ? t("Hide extra fields") : t("Barcode, supplier and more")}</button> : null}
                    {selectedPaymentInvoice ? <PaymentInvoiceContext meta={selectedPaymentInvoice} /> : null}
                  </div>
                  <div className="crud-modal-footer">
                    <Button disabled={loading} className="w-full sm:w-auto">
                      {loading ? t("Saving...") : mode === "edit" ? t("Save changes") : t("Create")}
                    </Button>
                    <Button type="button" variant="outline" onClick={closeDialog} className="w-full sm:w-auto">{t("Cancel")}</Button>
                  </div>
                </form>
              ) : null}

              {detailRow && mode === "closed" ? (
                <section aria-live="polite">
                  <div className="crud-modal-heading">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="crud-detail-icon">
                        <Info className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p id="crud-modal-title" className="text-lg font-semibold tracking-normal break-words">{t("Details for")} {rowLabel(t, detailRow)}</p>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("Review the full record without entering edit mode.")}</p>
                      </div>
                    </div>
                    <div className="ml-auto flex shrink-0 gap-2">
                      {endpoint === "/api/invoices" || endpoint === "/api/products" ? (
                        <PrintLink kind={endpoint === "/api/invoices" ? "invoice" : "label"} id={detailRow.id} label={endpoint === "/api/invoices" ? t("Print invoice") : t("Print label")} />
                      ) : null}
                      {detailCanUpdate ? (
                        <Button type="button" size="sm" variant="outline" onClick={(event) => openEdit(detailRow, event)} disabled={loading}>
                          <Edit3 className="size-3.5" />{t("Edit")}</Button>
                      ) : null}
                      <Button type="button" size="icon" variant="outline" onClick={closeDialog} title={t("Close details")}>
                        <X className="size-4" />
                      </Button>
                    </div>
                  </div>
                  <div className="crud-modal-body">
                    <div className="crud-detail-grid">
                      {detailList.map((item) => (
                        <div key={item.key} className="crud-detail-item">
                          <span>{t(item.label)}</span>
                          <strong>{["status", "role", "method", "channelDisplay", "customerTypeDisplay"].includes(item.key) ? legacyEnumLabel(t, item.value) : item.value}</strong>
                        </div>
                      ))}
                    </div>
                    {showInvoiceBreakdown ? <InvoiceDetailBreakdown invoice={detailRow} /> : null}
                  </div>
                </section>
              ) : null}

              {deleteRow && mode === "closed" ? (
                <section aria-live="polite">
                  <div className="crud-modal-heading">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="crud-detail-icon bg-destructive/12 text-destructive">
                        <Trash2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p id="crud-modal-title" className="text-lg font-semibold tracking-normal break-words">{t(deleteVerb)} {rowLabel(t, deleteRow)}?</p>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("This action is protected and will update the record according to your role permissions.")}</p>
                      </div>
                    </div>
                    <Button type="button" size="icon" variant="outline" onClick={closeDialog} title={t("Close confirmation")} disabled={loading}>
                      <X className="size-4" />
                    </Button>
                  </div>
                  {message ? <div role="alert" className="status-message mx-5 mt-4 border-destructive/20 bg-destructive/10 text-destructive">{message}</div> : null}
                  <div className="crud-modal-body">
                    <div className="crud-delete-panel">
                      <p className="text-sm leading-6 text-muted-foreground">{formatLegacyCopy(t, "Confirm this action: {0}. You can still go back.", t(deleteVerb))}</p>
                      <div className="mt-4 rounded-2xl border border-border/70 bg-muted/20 p-4">
                        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{t("Selected record")}</span>
                        <strong className="mt-1 block truncate text-base">{rowLabel(t, deleteRow)}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="crud-modal-footer">
                    <Button type="button" variant="destructive" onClick={() => confirmDelete(deleteRow)} disabled={loading}>
                      {loading ? `${t(deleteVerb)}...` : t(deleteVerb)}
                    </Button>
                    <Button type="button" variant="outline" onClick={closeDialog} disabled={loading}>{t("Cancel")}</Button>
                  </div>
                </section>
              ) : null}
            </div>
          </div>
          </ModalPortal>
        ) : null}
        {singleCardMode ? (
          <div className="crud-single-record-wrap">
            {rows[0] ? (
              (() => {
                const row = rows[0];
                const rowUpdateAllowed = canUpdateRow ? canUpdateRow(row) : canUpdateRowKey ? Boolean(row[canUpdateRowKey]) : true;
                const rowDeleteAllowed = canDeleteRow ? canDeleteRow(row) : canDeleteRowKey ? Boolean(row[canDeleteRowKey]) : true;
                const rowCanUpdate = Boolean(canUpdate && rowUpdateAllowed);
                const rowCanDelete = Boolean(canDelete && rowDeleteAllowed);

                return (
                  <div className="crud-single-record-card">
                    <div className="min-w-0">
                      <div className="crud-single-record-heading">
                        <span className="crud-detail-icon">
                          <Info className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p>{rowLabel(t, row)}</p>
                          <span>{t("Primary workspace shop profile")}</span>
                        </div>
                      </div>
                      <div className="crud-single-record-grid">
                        {columns.map((column) => (
                          <div key={column.key} className="crud-single-record-field">
                            <span>{column.label}</span>
                            <strong>{cellContent(t, column, row)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="crud-single-record-actions">
                      {canViewDetails ? (
                        <Button size="sm" variant="secondary" onClick={(event) => openDetails(row, event)} disabled={loading}>
                          <Eye className="size-3.5" />{t("Details")}</Button>
                      ) : null}
                      {rowCanUpdate ? (
                        <Button size="sm" variant="outline" onClick={(event) => openEdit(row, event)} disabled={loading}>
                          <Edit3 className="size-3.5" />{t("Edit")}</Button>
                      ) : null}
                      {rowCanDelete ? (
                        <Button size="sm" variant="destructive" onClick={(event) => requestDelete(row, event)} disabled={loading}>
                          <Trash2 className="size-3.5" />
                          {t(deleteLabel)}
                        </Button>
                      ) : null}
                      {!canViewDetails && !rowCanUpdate && !rowCanDelete ? <Badge variant="outline">{t("Protected")}</Badge> : null}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="crud-single-record-card">
                <div className="empty-state">{t(emptyState)}</div>
              </div>
            )}
          </div>
        ) : (
          <>
        <div className={cn("crud-table-scroll relative overflow-x-auto", isPending && "is-loading")}>
          {isPending ? (
            <div className="crud-table-pending" aria-live="polite" aria-label={t("Loading records")}>
              <span />
              <span />
              <span />
            </div>
          ) : null}
          <table className="crud-table w-full min-w-[760px] text-sm">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className={cn("px-5 py-4 text-left", isNumericColumn(column.key) && "text-right", column.className)}>
                    {column.label}
                  </th>
                ))}
                {hasActionColumn ? <th className="px-5 py-4 text-right">{t("Actions")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {pageRows.length ? (
                pageRows.map((row) => {
                  const rowUpdateAllowed = canUpdateRow ? canUpdateRow(row) : canUpdateRowKey ? Boolean(row[canUpdateRowKey]) : true;
                  const rowDeleteAllowed = canDeleteRow ? canDeleteRow(row) : canDeleteRowKey ? Boolean(row[canDeleteRowKey]) : true;
                  const rowCanUpdate = Boolean(canUpdate && rowUpdateAllowed);
                  const rowCanDelete = Boolean(canDelete && rowDeleteAllowed);

                  return (
                    <tr key={row.id} className="border-t border-border/60 align-top">
                      {columns.map((column) => (
                        <td key={column.key} data-label={column.label} className={cn("px-5 py-4", isNumericColumn(column.key) && "text-right tabular-nums", column.className)}>
                          {cellContent(t, column, row)}
                        </td>
                      ))}
                      {hasActionColumn ? (
                        <td data-label={t("Actions")} className="px-5 py-4">
                          <div className="flex flex-wrap justify-end gap-2">
                            {canViewDetails ? (
                              <Button size="sm" variant="secondary" onClick={(event) => openDetails(row, event)} disabled={loading}>
                                <Eye className="size-3.5" />{t("Details")}</Button>
                            ) : null}
                            {rowCanUpdate ? (
                              <Button size="sm" variant="outline" onClick={(event) => openEdit(row, event)} disabled={loading}>
                                <Edit3 className="size-3.5" />{t("Edit")}</Button>
                            ) : null}
                            {rowCanDelete ? (
                              <Button size="sm" variant="destructive" onClick={(event) => requestDelete(row, event)} disabled={loading}>
                                <Trash2 className="size-3.5" />
                                {t(deleteLabel)}
                              </Button>
                            ) : null}
                            {!canViewDetails && !rowCanUpdate && !rowCanDelete ? <Badge variant="outline">{t("Protected")}</Badge> : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={columns.length + (hasActionColumn ? 1 : 0)} className="px-4 py-12">
                    <div className="empty-state">{hasActiveFilters ? t("No records match the current filters.") : t(emptyState)}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="crud-table-footer">
          <p>{t("Showing")} <strong>{visibleStart.toLocaleString()}-{visibleEnd.toLocaleString()}</strong> {t("of")} <strong>{totalRecords.toLocaleString()}</strong>
            {!serverPaged && filteredRows.length !== rows.length ? <span> {t("filtered from")} {rows.length.toLocaleString()}</span> : null}
          </p>
          <div className="crud-pagination">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (serverPaged) updateServerParams({ page: Math.max(1, safePage - 1) });
                else setPage((current) => Math.max(1, current - 1));
              }}
              disabled={safePage <= 1 || currentPageSize === 0 || isPending}
            >
              <ChevronLeft className="size-3.5" />{t("Previous")}</Button>
            <span>{t("Page")} {safePage.toLocaleString()} {t("of")} {totalPages.toLocaleString()}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (serverPaged) updateServerParams({ page: Math.min(totalPages, safePage + 1) });
                else setPage((current) => Math.min(totalPages, current + 1));
              }}
              disabled={safePage >= totalPages || currentPageSize === 0 || isPending}
            >{t("Next")}<ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
