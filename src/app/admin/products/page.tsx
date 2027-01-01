import { getServerCopy } from "@/lib/i18n/server";
import Link from "next/link";
import { workspacePath } from "@/lib/workspace";
import { WorkSummary } from "@/components/workspace/work-summary";
import { AlertTriangle, Boxes, Package } from "lucide-react";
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

export default async function ProductsPage({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const productFilters: any[] = [];
  const onlyLow = searchParams?.stock === "low";
  if (onlyLow) productFilters.push({status:"ACTIVE", stockQty:{lte:prisma.product.fields.reorderLevel}});
  if (table.query) {
    productFilters.push({
      OR: [
        { name: contains(table.query) },
        { sku: contains(table.query) },
        { barcode: contains(table.query) },
        { brand: contains(table.query) },
        { location: contains(table.query) },
        { aisle: contains(table.query) },
        { shelf: contains(table.query) },
        { productType: contains(table.query) },
        { category: { is: { name: contains(table.query) } } },
        { supplier: { is: { name: contains(table.query) } } }
      ]
    });
  }
  if (table.status) productFilters.push({ status: table.status });
  if (table.facet) productFilters.push({ category: { is: { name: table.facet } } });
  const productDateRange = dateRange("updatedAt", table.dateFrom, table.dateTo);
  if (productDateRange) productFilters.push(productDateRange);
  const productWhere = { shopId: user!.shopId, ...(productFilters.length ? { AND: productFilters } : {}) };
  const [productsRaw, productsTotal, categoriesRaw, suppliersRaw, metricProducts] = await Promise.all([
    prisma.product.findMany({ where: productWhere, include: { category: true, supplier: true }, orderBy: { updatedAt: "desc" }, skip: table.skip, take: table.take }),
    prisma.product.count({ where: productWhere }),
    prisma.category.findMany({ where: { shopId: user!.shopId }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { shopId: user!.shopId, status: "ACTIVE" }, orderBy: { name: "asc" } }),
    prisma.product.findMany({ where: { shopId: user!.shopId, status: "ACTIVE" }, select: { stockQty: true, costPrice: true, reorderLevel: true } })
  ]);
  const products = toPlain(productsRaw).map((product: any) => ({
    ...product,
    categoryName: product.category?.name || t("Uncategorized"),
    supplierName: product.supplier?.name || "-",
    retailLocation: [product.aisle, product.shelf].filter(Boolean).join(" / ") || product.location || "-",
    productTypeDisplay: product.productType || (product.isPerishable ? t("Perishable") : t("General")),
    stockDisplay: `${product.stockQty} ${product.unit}`,
    costDisplay: money(product.costPrice),
    saleDisplay: money(product.salePrice)
  }));
  const categories = toPlain(categoriesRaw);
  const suppliers = toPlain(suppliersRaw);
  const activeProducts = metricProducts;
  const value = activeProducts.reduce((sum: number, product: any) => sum + product.stockQty * Number(product.costPrice), 0);
  const low = activeProducts.filter((product: any) => product.stockQty <= product.reorderLevel);
  return (
    <>
      <SectionHeader title={t("Stock")} description={t("Add an item or check how much is left.")} />
      {onlyLow && <p className="sq-notice">{t("Showing low stock only.")} <Link className="font-semibold underline" href={workspacePath(user?.role,"products")}>{t("Show all stock")}</Link></p>}
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow={t("Inventory")}
          title={t("Stock intelligence deck")}
          description={t("A structured inventory cockpit for creating SKUs, reviewing pricing, locating stock and acting before reorder levels are crossed.")}
          icon={Package}
          badge={t("SKU operations")}
          stats={[
            { label: t("Active SKUs"), value: activeProducts.length },
            { label: t("Inventory value"), value: money(value) },
            { label: t("Low stock"), value: low.length }
          ]}
        />
        <ModuleInsightPanel
          title={t("Reorder signals")}
          description={t("The table below is searchable and role-aware, with archive protection and stock adjustment tracking.")}
          icon={AlertTriangle}
          insights={[
            { label: t("Tracked categories"), value: categories.length },
            { label: t("Items at risk"), value: low.length },
            { label: t("Stock value"), value: money(value) }
          ]}
        />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <MetricCard icon={Package} title={t("Active SKUs")} value={activeProducts.length} />
        <MetricCard icon={Boxes} title={t("Inventory value")} value={money(value)} tone="violet" />
        <MetricCard icon={AlertTriangle} title={t("Low stock")} value={low.length} tone="amber" />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <CrudManager
          title={t("Your products")}
          description={t("Create, edit, archive and review product records. Stock edits create adjustment movements automatically.")}
          endpoint="/api/products"
          rows={products}
          pagination={paginationMeta(table, productsTotal)}
          filterConfig={{
            statusKey: "status",
            statusOptions: ["ACTIVE", "ARCHIVED"],
            facetKey: "categoryName",
            facetLabel: t("Category"),
            facetOptions: categories.map((category: any) => category.name),
            dateKey: "updatedAt",
            dateLabel: t("Updated")
          }}
          fields={[
            { key: "name", label: t("Product name"), required: true },
            { key: "sku", label: "SKU" },
            { key: "barcode", label: "Barcode" },
            { key: "brand", label: "Brand" },
            { key: "categoryId", label: t("Category"), type: "select", options: categories.map((category: any) => ({ label: category.name, value: category.id })) },
            { key: "supplierId", label: t("Primary supplier"), type: "select", options: suppliers.map((supplier: any) => ({ label: supplier.name, value: supplier.id })) },
            { key: "unit", label: t("Base unit (e.g. pcs, kg)") },
            { key: "packUnit", label: t("Pack unit (e.g. Box, Carton)") },
            { key: "packSize", label: t("Pack size (e.g. 12)"), type: "number" },
            { key: "costPrice", label: t("Average cost price (per base unit)"), type: "number", required: true },
            { key: "latestPurchaseCost", label: t("Latest purchase cost"), type: "number", hideOnCreate: true, readOnly: true },
            { key: "salePrice", label: t("Sale price"), type: "number", required: true },
            { key: "taxRate", label: t("Tax rate %"), type: "number" },
            { key: "discountRate", label: t("Discount rate %"), type: "number" },
            { key: "stockQty", label: t("System stock quantity"), type: "number", required: true },
            { key: "physicalCount", label: t("Cycle Count (Physical count on shelf)"), type: "number", hideOnCreate: true },
            { key: "stockAdjustmentReason", label: t("Stock adjustment reason"), type: "select", hideOnCreate: true, options: [{ label: t("Damage"), value: "Damage" }, { label: t("Count correction"), value: "Count correction" }, { label: t("Expired item"), value: "Expired item" }, { label: t("Theft/loss"), value: "Theft/loss" }, { label: t("Supplier return"), value: "Supplier return" }, { label: t("Manual correction"), value: "Manual correction" }, { label: t("Other"), value: "Other" }] },
            { key: "stockAdjustmentNote", label: t("Adjustment note (if Other)"), type: "text", hideOnCreate: true, span: "full" },
            { key: "reorderLevel", label: t("Low stock level"), type: "number" },
            { key: "reorderQuantity", label: t("Reorder quantity"), type: "number" },
            { key: "location", label: t("Location") },
            { key: "aisle", label: t("Aisle/counter") },
            { key: "shelf", label: "Shelf" },
            { key: "productType", label: t("Product type") },
            { key: "isPerishable", label: t("Is Perishable/Batch Tracked?"), type: "checkbox", span: "full" },
            { key: "batchNo", label: "Batch number", showWhen: { key: "isPerishable", truthy: true } },
            { key: "manufactureDate", label: t("Manufacture date"), type: "date" as any, showWhen: { key: "isPerishable", truthy: true } },
            { key: "expiryDate", label: t("Expiry date"), type: "date" as any, showWhen: { key: "isPerishable", truthy: true } },
            { key: "description", label: t("Description"), type: "textarea", span: "full" },
            { key: "status", label: t("Status"), type: "select", hideOnCreate: true, options: [{ label: t("Active"), value: "ACTIVE" }, { label: t("Archived"), value: "ARCHIVED" }] }
          ]}
          columns={[
            { key: "name", label: t("Product") },
            { key: "sku", label: "SKU" },
            { key: "categoryName", label: t("Category") },
            { key: "supplierName", label: "Supplier" },
            { key: "retailLocation", label: t("Location") },
            { key: "stockDisplay", label: t("Stock") },
            { key: "costDisplay", label: t("Cost") },
            { key: "saleDisplay", label: t("Sale") },
            { key: "status", label: t("Status") }
          ]}
          canCreate={can(user?.role, "products", "create")}
          canUpdate={can(user?.role, "products", "update")}
          canDelete={can(user?.role, "products", "delete")}
          createLabel={t("Add product")}
          deleteLabel={t("Archive")}
          deleteVerb={t("Archive")}
        />
      </div>
    </>
  );
}
