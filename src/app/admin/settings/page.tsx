import { getServerCopy } from "@/lib/i18n/server";
import { WorkSummary } from "@/components/workspace/work-summary";
import { Settings as SettingsIcon } from "lucide-react";
import { CrudManager } from "@/components/workspace/crud-manager";
import { MetricCard } from "@/components/workspace/metric-card";
import { ModuleHero, ModuleInsightPanel } from "@/components/workspace/module-hero";
import { SectionHeader } from "@/components/workspace/section-header";
import { SettingsTabs } from "@/components/workspace/settings-tabs";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toPlain } from "@/lib/utils";

export default async function Settings() {
  const t = await getServerCopy();
  const user = await getCurrentUser();
  const shop = toPlain(user!.shop);
  return (
    <>
      <SectionHeader title={t("Business settings")} description={t("Update your details and preferences.")} />
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow="Settings"
          title={t("Workspace identity")}
          description={t("Control the shop profile that appears across invoices, reports, AI context and the operational shell.")}
          icon={SettingsIcon}
          badge={t("Configuration")}
          stats={[
            { label: t("Shop"), value: shop.name },
            { label: t("City"), value: shop.city },
            { label: "Currency", value: shop.currency }
          ]}
        />
        <ModuleInsightPanel
          title={t("Profile signals")}
          description={t("Keep contact and currency details accurate so every generated document and report stays consistent.")}
          icon={SettingsIcon}
          insights={[
            { label: "Phone", value: shop.phone || t("Not set") },
            { label: t("City"), value: shop.city },
            { label: "Currency", value: shop.currency }
          ]}
        />
      </div>
      <div className="mt-6">
        <MetricCard icon={SettingsIcon} title={t("Workspace")} value={shop.name} helper={`${shop.city} - ${shop.currency}`} />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <SettingsTabs
          profilePanel={
            <CrudManager
              title={t("Shop profile")}
              description={t("Admins and managers can update the operational shop profile used across invoices, reports and workspace context.")}
              endpoint="/api/shops"
              rows={[shop]}
              fields={[
                { key: "name", label: t("Shop name"), required: true },
                { key: "city", label: t("City"), required: true },
                { key: "address", label: t("Address"), span: "half" },
                { key: "phone", label: "Phone" },
                { key: "currency", label: "Currency", required: true }
              ]}
              columns={[
                { key: "name", label: t("Shop") },
                { key: "city", label: t("City") },
                { key: "address", label: t("Address") },
                { key: "phone", label: "Phone" },
                { key: "currency", label: "Currency" }
              ]}
              canCreate={false}
              canUpdate={can(user?.role, "settings", "update")}
              canDelete={false}
              emptyState={t("No shop profile found.")}
              displayMode="single-card"
            />
          }
        />
      </div>
    </>
  );
}
