import { getServerCopy } from "@/lib/i18n/server";
import { WorkSummary } from "@/components/workspace/work-summary";
import { Users, WalletCards } from "lucide-react";
import { CrudManager } from "@/components/workspace/crud-manager";
import { MetricCard } from "@/components/workspace/metric-card";
import { ModuleHero, ModuleInsightPanel } from "@/components/workspace/module-hero";
import { SectionHeader } from "@/components/workspace/section-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { contains, dateRange, paginationMeta, readTableState, type TableSearchParams } from "@/lib/table-pagination";
import { toPlain } from "@/lib/utils";

function money(value: any) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

export default async function Customers({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const customerFilters: any[] = [];
  if (table.query) {
    customerFilters.push({
      OR: [
        { name: contains(table.query) },
        { phone: contains(table.query) },
        { whatsapp: contains(table.query) },
        { email: contains(table.query) },
        { address: contains(table.query) },
        { area: contains(table.query) },
        { city: contains(table.query) },
        { customerType: contains(table.query) },
        { loyaltyCardNo: contains(table.query) },
        { notes: contains(table.query) }
      ]
    });
  }
  if (table.facet) customerFilters.push({ customerType: table.facet });
  const customerDateRange = dateRange("updatedAt", table.dateFrom, table.dateTo);
  if (customerDateRange) customerFilters.push(customerDateRange);
  const customerWhere = { shopId: user!.shopId, ...(customerFilters.length ? { AND: customerFilters } : {}) };
  const [customersRaw, customersTotal, customerCount, customerBalance] = await Promise.all([
    prisma.customer.findMany({ where: customerWhere, include: { _count: { select: { invoices: true } } }, orderBy: { balance: "desc" }, skip: table.skip, take: table.take }),
    prisma.customer.count({ where: customerWhere }),
    prisma.customer.count({ where: { shopId: user!.shopId } }),
    prisma.customer.aggregate({ where: { shopId: user!.shopId }, _sum: { balance: true } })
  ]);
  const customers = toPlain(customersRaw).map((customer: any) => ({
    ...customer,
    invoiceCount: customer._count?.invoices || 0,
    loyaltyDisplay: customer.loyaltyCardNo ? `${customer.loyaltyCardNo} / ${Number(customer.loyaltyPoints || 0).toLocaleString()} pts` : "-",
    areaDisplay: [customer.area, customer.city].filter(Boolean).join(", ") || customer.address || "-",
    customerTypeDisplay: customer.customerType || "Retail",
    balanceDisplay: money(customer.balance),
    creditLimitDisplay: money(customer.creditLimit)
  }));
  const dues = Math.max(Number(customerBalance._sum.balance || 0), 0);

  return (
    <>
      <SectionHeader title={t("Customers")} description={t("Find a customer or check their balance.")} />
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow={t("Customers")}
          title={t("Customer ledger cockpit")}
          description={t("A searchable customer workspace for balances, contacts, credit limits and service history, tuned for counter staff and managers.")}
          icon={Users}
          badge={t("Ledger view")}
          stats={[
            { label: t("Customers"), value: customerCount },
            { label: t("Outstanding"), value: money(dues) },
            { label: t("Showing"), value: customers.length }
          ]}
        />
        <ModuleInsightPanel
          title={t("Receivable pressure")}
          description={t("Use this module to spot high-balance customers and keep contact data clean for reminders.")}
          icon={WalletCards}
          insights={[
            { label: t("Total accounts"), value: customerCount },
            { label: t("Receivables"), value: money(dues) },
            { label: t("Average balance"), value: money(customerCount ? dues / customerCount : 0) }
          ]}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <MetricCard icon={Users} title={t("Customers")} value={customerCount} />
        <MetricCard icon={WalletCards} title={t("Outstanding receivables")} value={money(dues)} tone="amber" />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <CrudManager
          title={t("Customer accounts")}
          description={t("Staff can create and update customer accounts; admins and managers can remove unused records.")}
          endpoint="/api/customers"
          rows={customers}
          pagination={paginationMeta(table, customersTotal)}
          filterConfig={{
            facetKey: "customerTypeDisplay",
            facetLabel: t("Type"),
            facetOptions: ["WALK_IN_LOYALTY", "FAMILY_MONTHLY", "OFFICE_PANTRY", "BULK_BUYER"],
            dateKey: "updatedAt",
            dateLabel: t("Updated")
          }}
          fields={[
            { key: "name", label: t("Customer name"), required: true },
            { key: "phone", label: "Phone" },
            { key: "whatsapp", label: "WhatsApp" },
            { key: "email", label: "Email", type: "email" },
            { key: "address", label: t("Address"), span: "half" },
            { key: "area", label: t("Area") },
            { key: "city", label: t("City") },
            { key: "customerType", label: t("Customer type"), type: "select", options: [{ label: t("Walk-in loyalty"), value: "WALK_IN_LOYALTY" }, { label: t("Family monthly"), value: "FAMILY_MONTHLY" }, { label: t("Office pantry"), value: "OFFICE_PANTRY" }, { label: t("Bulk buyer"), value: "BULK_BUYER" }] },
            { key: "loyaltyCardNo", label: t("Loyalty card no") },
            { key: "loyaltyPoints", label: t("Loyalty points"), type: "number" },
            { key: "preferredPaymentMethod", label: t("Preferred payment"), type: "select", options: [{ label: t("Cash"), value: "CASH" }, { label: t("Card"), value: "CARD" }, { label: t("Bank transfer"), value: "BANK_TRANSFER" }, { label: "JazzCash", value: "JAZZCASH" }, { label: "EasyPaisa", value: "EASYPAISA" }, { label: t("Cheque"), value: "CHEQUE" }, { label: t("Other"), value: "OTHER" }] },
            { key: "creditLimit", label: t("Credit limit"), type: "number" },
            { key: "balance", label: t("Current balance"), type: "number", readOnly: true },
            { key: "openingBalance", label: t("Opening balance"), type: "number", hideOnEdit: true },
            { key: "balanceAdjustment", label: t("Adjust balance (+/-)"), type: "number", hideOnCreate: true },
            { key: "balanceAdjustmentReason", label: t("Adjustment reason"), type: "select", hideOnCreate: true, options: [{ label: t("Opening balance correction"), value: "Opening balance correction" }, { label: t("Discount/Write-off"), value: "Discount/Write-off" }, { label: t("Refund adjustment"), value: "Refund adjustment" }, { label: t("Other"), value: "Other" }] },
            { key: "balanceAdjustmentNote", label: t("Adjustment note"), type: "text", hideOnCreate: true, span: "full" },
            { key: "status", label: t("Status"), type: "select", hideOnCreate: true, options: [{ label: t("Active"), value: "ACTIVE" }, { label: t("Inactive"), value: "INACTIVE" }] },
            { key: "notes", label: t("Notes"), type: "textarea", span: "full" }
          ]}
          columns={[
            { key: "name", label: t("Customer") },
            { key: "phone", label: "Phone" },
            { key: "areaDisplay", label: t("Area") },
            { key: "customerTypeDisplay", label: t("Type") },
            { key: "loyaltyDisplay", label: t("Loyalty") },
            { key: "invoiceCount", label: t("Invoices") },
            { key: "creditLimitDisplay", label: t("Credit limit") },
            { key: "balanceDisplay", label: t("Balance") },
            { key: "status", label: t("Status") }
          ]}
          canCreate={can(user?.role, "customers", "create")}
          canUpdate={can(user?.role, "customers", "update")}
          canDelete={can(user?.role, "customers", "delete")}
          createLabel={t("Add customer")}
        />
      </div>
    </>
  );
}
