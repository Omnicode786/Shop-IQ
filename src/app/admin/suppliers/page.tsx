import { getServerCopy } from "@/lib/i18n/server";
import { WorkSummary } from "@/components/workspace/work-summary";
import { Truck, WalletCards } from "lucide-react";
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

export default async function Suppliers({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const supplierFilters: any[] = [];
  if (table.query) {
    supplierFilters.push({
      OR: [
        { name: contains(table.query) },
        { phone: contains(table.query) },
        { email: contains(table.query) },
        { address: contains(table.query) },
        { contactPerson: contains(table.query) },
        { supplierType: contains(table.query) },
        { paymentTerms: contains(table.query) },
        { ntn: contains(table.query) },
        { gstNumber: contains(table.query) },
        { notes: contains(table.query) }
      ]
    });
  }
  if (table.facet) supplierFilters.push({ supplierType: table.facet });
  const supplierDateRange = dateRange("updatedAt", table.dateFrom, table.dateTo);
  if (supplierDateRange) supplierFilters.push(supplierDateRange);
  const supplierWhere = { shopId: user!.shopId, ...(supplierFilters.length ? { AND: supplierFilters } : {}) };
  const [suppliersRaw, suppliersTotal, supplierCount, supplierBalance, supplierTypesRaw] = await Promise.all([
    prisma.supplier.findMany({ where: supplierWhere, include: { _count: { select: { purchases: true } } }, orderBy: { balance: "desc" }, skip: table.skip, take: table.take }),
    prisma.supplier.count({ where: supplierWhere }),
    prisma.supplier.count({ where: { shopId: user!.shopId } }),
    prisma.supplier.aggregate({ where: { shopId: user!.shopId }, _sum: { balance: true }, _avg: { reliabilityScore: true } }),
    prisma.supplier.findMany({ where: { shopId: user!.shopId, supplierType: { not: null } }, select: { supplierType: true }, distinct: ["supplierType"], orderBy: { supplierType: "asc" } })
  ]);
  const suppliers = toPlain(suppliersRaw).map((supplier: any) => ({
    ...supplier,
    purchaseCount: supplier._count?.purchases || 0,
    supplierTypeDisplay: supplier.supplierType || "General",
    leadTimeDisplay: supplier.leadTimeDays === null || supplier.leadTimeDays === undefined ? "-" : `${supplier.leadTimeDays} days`,
    reliabilityDisplay: `${supplier.reliabilityScore}%`,
    balanceDisplay: money(supplier.balance),
    statusDisplay: supplier.status || "ACTIVE"
  }));
  const dues = Math.max(Number(supplierBalance._sum.balance || 0), 0);
  const supplierTypeOptions = toPlain(supplierTypesRaw).map((supplier: any) => supplier.supplierType).filter(Boolean);

  return (
    <>
      <SectionHeader title="Suppliers" description={t("Find a supplier or check what you owe.")} />
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow="Suppliers"
          title={t("Supplier reliability desk")}
          description={t("A supplier control surface for payables, contact data, purchase relationships and reliability scoring.")}
          icon={Truck}
          badge={t("Payable view")}
          stats={[
            { label: "Suppliers", value: supplierCount },
            { label: t("Payables"), value: money(dues) },
            { label: t("Avg reliability"), value: `${Math.round(Number(supplierBalance._avg.reliabilityScore || 0))}%` }
          ]}
        />
        <ModuleInsightPanel
          title={t("Purchase readiness")}
          description={t("Keep supplier records complete before purchasing so stock intake and payables stay clean.")}
          icon={WalletCards}
          insights={[
            { label: t("Supplier accounts"), value: supplierCount },
            { label: t("Outstanding payable"), value: money(dues) },
            { label: t("Purchase-linked"), value: suppliers.filter((supplier: any) => supplier.purchaseCount > 0).length }
          ]}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <MetricCard icon={Truck} title="Suppliers" value={supplierCount} />
        <MetricCard icon={WalletCards} title={t("Payables")} value={money(dues)} tone="rose" />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <CrudManager
          title={t("Supplier accounts")}
          description={t("Admins and managers can create, edit and remove unused supplier records. Staff keep read-only visibility.")}
          endpoint="/api/suppliers"
          rows={suppliers}
          pagination={paginationMeta(table, suppliersTotal)}
          filterConfig={{
            facetKey: "supplierTypeDisplay",
            facetLabel: t("Type"),
            facetOptions: supplierTypeOptions,
            dateKey: "updatedAt",
            dateLabel: t("Updated")
          }}
          fields={[
            { key: "name", label: t("Supplier name"), required: true },
            { key: "phone", label: "Phone" },
            { key: "email", label: "Email", type: "email" },
            { key: "address", label: t("Address"), span: "half" },
            { key: "contactPerson", label: t("Contact person") },
            { key: "supplierType", label: t("Supplier type") },
            { key: "paymentTerms", label: t("Payment terms") },
            { key: "leadTimeDays", label: t("Lead time days"), type: "number" },
            { key: "ntn", label: "NTN" },
            { key: "gstNumber", label: "GST number" },
            { key: "balance", label: t("Current payable"), type: "number", readOnly: true },
            { key: "openingBalance", label: t("Opening payable"), type: "number", hideOnEdit: true },
            { key: "balanceAdjustment", label: t("Adjust balance (+/-)"), type: "number", hideOnCreate: true },
            { key: "balanceAdjustmentReason", label: t("Adjustment reason"), type: "select", hideOnCreate: true, options: [{ label: t("Opening balance correction"), value: "Opening balance correction" }, { label: t("Supplier discount/waiver"), value: "Supplier discount/waiver" }, { label: t("Refund adjustment"), value: "Refund adjustment" }, { label: t("Other"), value: "Other" }] },
            { key: "balanceAdjustmentNote", label: t("Adjustment note"), type: "text", hideOnCreate: true, span: "full" },
            { key: "reliabilityScore", label: t("Reliability score"), type: "number" },
            { key: "status", label: t("Status"), type: "select", options: [{ label: t("Active"), value: "ACTIVE" }, { label: t("Inactive"), value: "INACTIVE" }] },
            { key: "notes", label: t("Notes"), type: "textarea", span: "full" }
          ]}
          columns={[
            { key: "name", label: "Supplier" },
            { key: "contactPerson", label: t("Contact") },
            { key: "supplierTypeDisplay", label: t("Type") },
            { key: "leadTimeDisplay", label: t("Lead time") },
            { key: "purchaseCount", label: t("Purchases") },
            { key: "reliabilityDisplay", label: t("Reliability") },
            { key: "balanceDisplay", label: t("Balance") },
            { key: "statusDisplay", label: t("Status") }
          ]}
          canCreate={can(user?.role, "suppliers", "create")}
          canUpdate={can(user?.role, "suppliers", "update")}
          canDelete={can(user?.role, "suppliers", "delete")}
          createLabel={t("Add supplier")}
        />
      </div>
    </>
  );
}
