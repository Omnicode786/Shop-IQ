import { getServerCopy } from "@/lib/i18n/server";
import { PurchaseDelivery } from "@/components/warehouse/purchase-delivery";
import { WorkSummary } from "@/components/workspace/work-summary";
import { Truck } from "lucide-react";
import { CrudManager } from "@/components/workspace/crud-manager";
import { MetricCard } from "@/components/workspace/metric-card";
import { ModuleHero, ModuleInsightPanel } from "@/components/workspace/module-hero";
import { PurchaseFlow } from "@/components/workspace/purchase-flow";
import { SupplierPaymentFlow } from "@/components/workspace/supplier-payment-flow";
import { SectionHeader } from "@/components/workspace/section-header";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { contains, dateRange, paginationMeta, readTableState, type TableSearchParams } from "@/lib/table-pagination";
import { formatDate, toPlain } from "@/lib/utils";

function money(value: any) {
  return `PKR ${Number(value || 0).toLocaleString()}`;
}

export default async function Purchases({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const purchaseFilters: any[] = [];
  purchaseFilters.push({ status: { notIn: ["PAYMENT_OUT", "REFUND_IN"] } });
  if (table.query) {
    purchaseFilters.push({
      OR: [
        { purchaseNo: contains(table.query) },
        { notes: contains(table.query) },
        { supplier: { is: { name: contains(table.query) } } }
      ]
    });
  }
  if (table.status) purchaseFilters.push({ status: table.status });
  if (table.facet) purchaseFilters.push({ supplier: { is: { name: table.facet } } });
  const purchaseDateRange = dateRange("purchaseDate", table.dateFrom, table.dateTo);
  if (purchaseDateRange) purchaseFilters.push(purchaseDateRange);
  const purchaseWhere = { shopId: user!.shopId, ...(purchaseFilters.length ? { AND: purchaseFilters } : {}) };
  const [purchasesRaw, purchasesTotal, purchaseMetrics, suppliersRaw, productsRaw, openPurchasesRaw] = await Promise.all([
    prisma.purchase.findMany({ where: purchaseWhere, include: { supplier: true, _count: { select: { items: true } } }, orderBy: { purchaseDate: "desc" }, skip: table.skip, take: table.take }),
    prisma.purchase.count({ where: purchaseWhere }),
    prisma.purchase.aggregate({ where: { shopId: user!.shopId, status: { notIn: ["PAYMENT_OUT", "REFUND_IN", "CANCELLED"] } }, _sum: { total: true, dueAmount: true }, _count: true }),
    prisma.supplier.findMany({ where: { shopId: user!.shopId, status: "ACTIVE" }, orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { shopId: user!.shopId }, orderBy: { name: "asc" } }),
    prisma.purchase.findMany({ where: { shopId: user!.shopId, status: { notIn: ["CANCELLED", "PAYMENT_OUT", "REFUND_IN"] }, dueAmount: { gt: 0 }, supplierId: { not: null } }, include: { supplier: true }, orderBy: { purchaseDate: "desc" }, take: 250 })
  ]);
  const purchases = toPlain(purchasesRaw).map((purchase: any) => ({
    ...purchase,
    supplierName: purchase.supplier?.name || "General",
    purchaseDateDisplay: formatDate(purchase.purchaseDate),
    totalDisplay: money(purchase.total),
    dueDisplay: money(purchase.dueAmount),
    itemCount: purchase._count?.items || 0
  }));
  const suppliers = toPlain(suppliersRaw);
  const products = toPlain(productsRaw);
  const openPurchases = toPlain(openPurchasesRaw).map((purchase: any) => ({
    id: purchase.id,
    purchaseNo: purchase.purchaseNo,
    supplierId: purchase.supplierId,
    supplierName: purchase.supplier?.name || "Supplier",
    dueAmount: Number(purchase.dueAmount || 0),
    total: Number(purchase.total || 0)
  }));
  const total = Number(purchaseMetrics._sum.total || 0);
  const due = Number(purchaseMetrics._sum.dueAmount || 0);
  const purchaseCount = purchaseMetrics._count;
  const canCreatePurchase = can(user?.role, "purchases", "create");

  return (
    <>
      <SectionHeader title={t("Purchases")} description={t("Record stock bought from a supplier.")} />
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow={t("Purchases")}
          title={t("Stock intake control")}
          description={t("Create purchase records, receive product quantities and keep supplier payables tied to real inventory movement.")}
          icon={Truck}
          badge={t("Receiving desk")}
          stats={[
            { label: t("Purchases"), value: purchaseCount },
            { label: t("Order value"), value: money(total) },
            { label: "Suppliers", value: suppliers.length }
          ]}
        />
        <ModuleInsightPanel
          title={t("Receiving signals")}
          description={t("Purchases remain searchable by supplier, status, due amount and stock intake record.")}
          icon={Truck}
          insights={[
            { label: t("Purchase records"), value: purchaseCount },
            { label: t("Open due"), value: money(due) },
            { label: t("Products available"), value: products.length }
          ]}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <MetricCard icon={Truck} title={t("Purchases")} value={purchaseCount} />
        <MetricCard icon={Truck} title={t("Order value")} value={money(total)} tone="violet" />
        <MetricCard icon={Truck} title={t("Open payable")} value={money(due)} tone="rose" />
      </div>
      </WorkSummary>
      {canCreatePurchase && <PurchaseDelivery />}
      <div className="mt-6">
        <CrudManager
          title={t("Purchases")}
          description={t("Place an order or record a delivery. For a part delivery, choose Receive an existing order and enter the actual quantities.")}
          endpoint="/api/purchases"
          rows={purchases}
          pagination={paginationMeta(table, purchasesTotal)}
          filterConfig={{
            statusKey: "status",
            statusOptions: ["ORDERED", "RECEIVED", "PARTIAL", "CANCELLED"],
            facetKey: "supplierName",
            facetLabel: "Supplier",
            facetOptions: suppliers.map((supplier: any) => supplier.name),
            dateKey: "purchaseDate",
            dateLabel: t("Purchase date")
          }}
          submitShape="purchase"
          fields={[
            { key: "purchaseNo", label: t("Purchase number") },
            { key: "supplierId", label: "Supplier", type: "select", required: true, options: suppliers.map((supplier: any) => ({ label: supplier.name, value: supplier.id })) },
            { key: "productId", label: t("Product"), type: "select", required: true, hideOnEdit: true, options: products.map((product: any) => ({ label: product.name, value: product.id })) },
            { key: "quantity", label: t("Quantity"), type: "number", required: true, hideOnEdit: true },
            { key: "unitCost", label: t("Unit cost"), type: "number", hideOnEdit: true },
            { key: "paidAmount", label: t("Paid amount"), type: "number" },
            { key: "total", label: t("Total"), type: "number", hideOnCreate: true },
            { key: "status", label: t("Status"), type: "select", hideOnCreate: true, options: [{ label: t("Ordered"), value: "ORDERED" }, { label: t("Received"), value: "RECEIVED" }, { label: t("Partial"), value: "PARTIAL" }, { label: t("Cancelled"), value: "CANCELLED" }] },
            { key: "notes", label: t("Notes"), type: "textarea", span: "full" }
          ]}
          columns={[
            { key: "purchaseNo", label: t("Purchase") },
            { key: "supplierName", label: "Supplier" },
            { key: "purchaseDateDisplay", label: t("Date") },
            { key: "itemCount", label: "Items" },
            { key: "totalDisplay", label: t("Total") },
            { key: "dueDisplay", label: t("Due") },
            { key: "status", label: t("Status") }
          ]}
          canCreate={canCreatePurchase}
          createAction={
            <div className="flex gap-2">
              <SupplierPaymentFlow suppliers={suppliers} purchases={openPurchases} canCreate={canCreatePurchase} />
              <PurchaseFlow suppliers={suppliers} products={products} canCreate={canCreatePurchase} />
            </div>
          }
          canUpdate={can(user?.role, "purchases", "update")}
          canDelete={can(user?.role, "purchases", "delete")}
          createLabel={t("Create purchase")}
          deleteLabel={t("Cancel")}
          deleteVerb={t("Cancel")}
        />
      </div>
    </>
  );
}
