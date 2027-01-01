import { getServerCopy } from "@/lib/i18n/server";
import Link from "next/link";
import { workspacePath } from "@/lib/workspace";
import { karachiWorkday } from "@/lib/local-workday";
import { WorkSummary } from "@/components/workspace/work-summary";
import { ReceiptText } from "lucide-react";
import { BillingFlow } from "@/components/workspace/billing-flow";
import { CrudManager } from "@/components/workspace/crud-manager";
import { MetricCard } from "@/components/workspace/metric-card";
import { ModuleHero, ModuleInsightPanel } from "@/components/workspace/module-hero";
import { SectionHeader } from "@/components/workspace/section-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { paymentMethodFromBreakdown } from "@/lib/payment-workflow";
import { prisma } from "@/lib/prisma";
import { contains, dateRange, paginationMeta, readTableState, type TableSearchParams } from "@/lib/table-pagination";
import { formatDate, toPlain } from "@/lib/utils";

function money(value: any) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

function paymentMethodLabel(value?: string | null) {
  if (!value) return "-";
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function invoicePaymentMethod(invoice: any) {
  if (invoice.paymentBreakdown && typeof invoice.paymentBreakdown === "object") return paymentMethodFromBreakdown(invoice.paymentBreakdown);
  const invoicePayment = invoice.payments?.find((payment: any) => payment.direction === "CUSTOMER_IN");
  if (invoicePayment?.method) return invoicePayment.method;
  return Number(invoice.paidAmount || 0) > 0 ? "CASH" : "";
}

export default async function Billing({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const invoiceFilters: any[] = [];
  const todayOnly = searchParams?.period === "today";
  if (todayOnly) invoiceFilters.push({invoiceDate:karachiWorkday(), status:{notIn:["DRAFT","CANCELLED"]}, ...(user?.role === "STAFF" ? {createdById:user.id} : {})});
  if (table.query) {
    invoiceFilters.push({
      OR: [
        { invoiceNo: contains(table.query) },
        { receiptNo: contains(table.query) },
        { channel: contains(table.query) },
        { promoCode: contains(table.query) },
        { notes: contains(table.query) },
        { customer: { is: { name: contains(table.query) } } }
      ]
    });
  }
  if (table.status) invoiceFilters.push({ status: table.status });
  if (table.facet) invoiceFilters.push({ channel: table.facet });
  const invoiceDateRange = dateRange("invoiceDate", table.dateFrom, table.dateTo);
  if (invoiceDateRange) invoiceFilters.push(invoiceDateRange);
  const invoiceWhere = { shopId: user!.shopId, ...(invoiceFilters.length ? { AND: invoiceFilters } : {}) };
  const [invoicesRaw, invoicesTotal, invoiceMetrics, customersRaw, productsRaw] = await Promise.all([
    prisma.invoice.findMany({
      where: invoiceWhere,
      include: {
        customer: true,
        items: { include: { product: true }, orderBy: { id: "asc" } },
        payments: { where: { direction: "CUSTOMER_IN" }, orderBy: { paidAt: "asc" } },
        _count: { select: { items: true } }
      },
      orderBy: { invoiceDate: "desc" },
      skip: table.skip,
      take: table.take
    }),
    prisma.invoice.count({ where: invoiceWhere }),
    prisma.invoice.aggregate({ where: { shopId: user!.shopId }, _sum: { total: true, dueAmount: true }, _count: true }),
    prisma.customer.findMany({ where: { shopId: user!.shopId }, orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { shopId: user!.shopId, status: "ACTIVE" }, orderBy: { name: "asc" } })
  ]);
  const invoices = toPlain(invoicesRaw).map((invoice: any) => ({
    ...invoice,
    paymentMethod: invoicePaymentMethod(invoice),
    paymentMethodDisplay: paymentMethodLabel(invoicePaymentMethod(invoice)),
    customerName: invoice.customer?.name || t("Walk-in"),
    channelDisplay: invoice.channel || "POS",
    receiptDisplay: invoice.receiptNo || invoice.invoiceNo,
    invoiceDateDisplay: formatDate(invoice.invoiceDate),
    totalDisplay: money(invoice.total),
    dueDisplay: money(invoice.dueAmount),
    itemCount: invoice.items?.length || invoice._count?.items || 0
  }));
  const customers = toPlain(customersRaw);
  const activeCustomers = customers.filter((c: any) => c.status !== "INACTIVE");
  const products = toPlain(productsRaw);
  const total = Number(invoiceMetrics._sum.total || 0);
  const due = Number(invoiceMetrics._sum.dueAmount || 0);
  const invoiceCount = invoiceMetrics._count;
  const canCreateInvoice = can(user?.role, "invoices", "create");

  return (
    <>
      <SectionHeader title={t("Bills")} description={t("Create a bill or find a previous sale.")} />
      {todayOnly && <p className="sq-notice">{t("Showing today’s bills.")} <Link className="font-semibold underline" href={workspacePath(user?.role,"billing")}>{t("Show all bills")}</Link></p>}
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow={t("Billing")}
          title={t("Invoice command lane")}
          description={t("Create invoices from live inventory, settle paid amounts and keep stock movement consistent when records change.")}
          icon={ReceiptText}
          badge={t("Sales desk")}
          stats={[
            { label: t("Invoices"), value: invoiceCount },
            { label: t("Gross billed"), value: money(total) },
            { label: t("Sellable SKUs"), value: products.length }
          ]}
        />
        <ModuleInsightPanel
          title={t("Payment state")}
          description={t("Invoice status, due amount and customer context stay searchable in the operating table below.")}
          icon={ReceiptText}
          insights={[
            { label: t("Customers"), value: customers.length },
            { label: t("Invoice rows"), value: invoiceCount },
            { label: t("Open due"), value: money(due) }
          ]}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <MetricCard icon={ReceiptText} title={t("Invoices")} value={invoiceCount} />
        <MetricCard icon={ReceiptText} title={t("Gross billed")} value={money(total)} tone="emerald" />
        <MetricCard icon={ReceiptText} title={t("Open due")} value={money(due)} tone="amber" />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <CrudManager
          title={t("Invoices")}
          description={t("Create invoices from one product line, then update payment/status details. Cancelling an invoice reverses stock and open dues.")}
          endpoint="/api/invoices"
          rows={invoices}
          pagination={paginationMeta(table, invoicesTotal)}
          filterConfig={{
            statusKey: "status",
            statusOptions: ["DRAFT", "PAID", "PARTIAL", "UNPAID", "CANCELLED"],
            facetKey: "channelDisplay",
            facetLabel: t("Channel"),
            facetOptions: ["POS", "LOYALTY", "B2B"],
            dateKey: "invoiceDate",
            dateLabel: t("Invoice date")
          }}
          submitShape="invoice"
          fields={[
            { key: "invoiceNo", label: t("Invoice number") },
            { key: "customerId", label: t("Customer"), type: "select", options: customers.map((customer: any) => ({ label: customer.name, value: customer.id })) },
            { key: "productId", label: t("Product"), type: "select", required: true, hideOnEdit: true, options: products.map((product: any) => ({ label: `${product.name} (${product.stockQty} ${product.unit})`, value: product.id })) },
            { key: "quantity", label: t("Quantity"), type: "number", required: true, hideOnEdit: true },
            { key: "unitPrice", label: t("Unit price override"), type: "number", hideOnEdit: true },
            { key: "discount", label: t("Discount"), type: "number" },
            { key: "loyaltyDiscount", label: t("Loyalty discount"), type: "number" },
            { key: "tax", label: "Tax", type: "number" },
            { key: "paidAmount", label: t("Paid amount"), type: "number" },
            { key: "paymentMethod", label: t("Payment method"), type: "select", defaultValue: "CASH", options: [{ label: t("Cash"), value: "CASH" }, { label: "Bank transfer", value: "BANK_TRANSFER" }, { label: "Card", value: "CARD" }, { label: "JazzCash", value: "JAZZCASH" }, { label: "EasyPaisa", value: "EASYPAISA" }, { label: "Cheque", value: "CHEQUE" }, { label: t("Other"), value: "OTHER" }] },
            { key: "cashierCounter", label: t("Cashier counter") },
            { key: "channel", label: t("Channel"), type: "select", options: [{ label: "POS", value: "POS" }, { label: "Loyalty counter", value: "LOYALTY" }, { label: t("B2B / bulk"), value: "B2B" }] },
            { key: "promoCode", label: t("Promo code") },
            { key: "receiptNo", label: t("Receipt no") },
            { key: "total", label: t("Total"), type: "number", hideOnCreate: true },
            { key: "status", label: t("Status"), type: "select", hideOnCreate: true, options: [{ label: t("Draft"), value: "DRAFT" }, { label: t("Paid"), value: "PAID" }, { label: t("Partial"), value: "PARTIAL" }, { label: t("Unpaid"), value: "UNPAID" }, { label: t("Cancelled"), value: "CANCELLED" }] },
            { key: "notes", label: "Notes", type: "textarea", span: "full" }
          ]}
          columns={[
            { key: "invoiceNo", label: t("Invoice") },
            { key: "customerName", label: t("Customer") },
            { key: "channelDisplay", label: t("Channel") },
            { key: "paymentMethodDisplay", label: t("Payment") },
            { key: "receiptDisplay", label: t("Receipt") },
            { key: "invoiceDateDisplay", label: t("Date") },
            { key: "itemCount", label: "Items" },
            { key: "totalDisplay", label: t("Total") },
            { key: "dueDisplay", label: t("Due") },
            { key: "status", label: t("Status") }
          ]}
          canCreate={canCreateInvoice}
          createAction={<BillingFlow customers={activeCustomers} products={products} canCreate={canCreateInvoice} />}
          canUpdate={can(user?.role, "invoices", "update")}
          canDelete={can(user?.role, "invoices", "delete")}
          createLabel={t("Create invoice")}
          deleteLabel={t("Cancel")}
          deleteVerb={t("Cancel")}
        />
      </div>
    </>
  );
}
