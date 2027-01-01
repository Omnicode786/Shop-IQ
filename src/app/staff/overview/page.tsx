import { metricWindowLabel } from "@/lib/i18n/legacy-format";
import { getServerCopy } from "@/lib/i18n/server";
import { DollarSign, Package, ReceiptText, Users, WalletCards } from "lucide-react";
import { ActivityFeed } from "@/components/workspace/activity-feed";
import { DashboardRevenueChart } from "@/components/workspace/dashboard-chartjs";
import { DataTable } from "@/components/workspace/data-table";
import { MetricCard } from "@/components/workspace/metric-card";
import { QuickActions } from "@/components/workspace/quick-actions";
import { SectionHeader } from "@/components/workspace/section-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { getDashboardSnapshot } from "@/lib/data";

function money(value: number) {
  return `PKR ${Math.round(Number(value || 0)).toLocaleString()}`;
}

function EmptyRows({ label }: { label: string }) {
  return (
    <tr>
      <td className="px-5 py-8 text-sm text-muted-foreground" colSpan={3}>{label}</td>
    </tr>
  );
}

export default async function StaffDashboard() {
  const t = await getServerCopy();
  const user = await getCurrentUser();
  const snapshot = await getDashboardSnapshot(user!.shopId, user?.role);

  return (
    <>
      <SectionHeader
        eyebrow={t("Dashboard")}
        title={t("Counter overview")}
        description={t("A focused view for billing, customer service, payments and stock checks.")}
        action={<Badge variant="secondary">{t("Front counter")}</Badge>}
      />

      <div className="dashboard-v2-stack">
        <Card className="dashboard-v2-hero dashboard-v2-hero-staff overflow-hidden">
          <CardContent className="dashboard-v2-hero-inner">
            <div className="min-w-0">
              <div className="dashboard-v2-badge-row">
                <Badge variant="outline">{t("Staff workspace")}</Badge>
                <Badge variant="secondary">{metricWindowLabel(t, snapshot.metrics.salesWindowLabel)}</Badge>
              </div>
              <h2>{t("Ready for the next sale")}</h2>
              <p>{t("Create invoices, check inventory, add customers and record payments without leaving the counter flow.")}</p>
            </div>
            <div className="dashboard-v2-health dashboard-v2-health-simple">
              <strong>{snapshot.metrics.lowStockCount}</strong>
              <span>{t("low-stock items")}</span>
            </div>
          </CardContent>
        </Card>

        <div className="dashboard-v2-metrics">
          <MetricCard icon={DollarSign} title={t("Sales pulse")} value={money(snapshot.metrics.todaySales)} helper={metricWindowLabel(t, snapshot.metrics.salesWindowLabel)} tone="emerald" />
          <MetricCard icon={ReceiptText} title={t("Revenue")} value={money(snapshot.metrics.monthlyRevenue)} helper={metricWindowLabel(t, snapshot.metrics.revenueWindowLabel)} tone="primary" />
          <MetricCard icon={Package} title={t("Low stock")} value={snapshot.metrics.lowStockCount} helper={t("Needs manager attention")} tone="amber" />
          <MetricCard icon={WalletCards} title={t("Open dues")} value={money(snapshot.metrics.customerDues)} helper={t("Customer receivables")} tone="violet" />
        </div>

        <QuickActions
          title={t("Counter shortcuts")}
          actions={[
            { href: "/staff/billing", label: t("Create invoice"), description: t("Open guided billing"), icon: ReceiptText, tone: "blue" },
            { href: "/staff/products", label: t("Check stock"), description: t("Find inventory quickly"), icon: Package, tone: "amber" },
            { href: "/staff/customers", label: t("Add customer"), description: t("Update customer ledger"), icon: Users, tone: "emerald" },
            { href: "/staff/payments", label: t("Record payment"), description: t("Capture customer receipts"), icon: DollarSign, tone: "violet" }
          ]}
        />

        <DashboardRevenueChart data={snapshot.charts.revenueTimeline} total={snapshot.metrics.monthlyRevenue} label={metricWindowLabel(t, snapshot.metrics.revenueWindowLabel)} />

        <div className="dashboard-v2-lower-grid">
          <DataTable title={t("Low stock priorities")} description={t("Products that may slow billing if shelves are not refilled.")}>
            <table className="w-full min-w-[500px] text-sm">
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left">{t("Product")}</th>
                  <th className="px-5 py-3 text-right">{t("Stock")}</th>
                  <th className="px-5 py-3 text-right">{t("Reorder")}</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.lowStock.length ? snapshot.lowStock.slice(0, 8).map((product: any) => (
                  <tr key={product.id} className="border-t border-border/60">
                    <td className="px-5 py-3 font-medium">{product.name}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{product.stockQty}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{product.reorderQuantity}</td>
                  </tr>
                )) : <EmptyRows label={t("No low stock items right now.")} />}
              </tbody>
            </table>
          </DataTable>

          <Card className="dashboard-v2-activity overflow-hidden">
            <CardContent className="p-5">
              <div className="mb-4">
                <p className="dashboard-chart-kicker">{t("Activity")}</p>
                <h3 className="text-base font-semibold tracking-normal">{t("Store stream")}</h3>
              </div>
              <ActivityFeed items={snapshot.activities} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
