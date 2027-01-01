import { getServerCopy } from "@/lib/i18n/server";
import { WorkSummary } from "@/components/workspace/work-summary";
import { Palette, Settings as SettingsIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AppearanceSettingsPanel } from "@/components/workspace/settings-tabs";
import { SectionHeader } from "@/components/workspace/section-header";
import { getCurrentUser } from "@/lib/auth";

export default async function StaffSettings() {
  const t = await getServerCopy();
  const user = await getCurrentUser();

  return (
    <>
      <SectionHeader
        eyebrow="Settings"
        title={t("Appearance")}
        description={t("Choose the workspace theme, UI mode and ShopIQ palette for this device.")}
        action={<Badge variant="secondary">{t("Personal")}</Badge>}
      />

      <WorkSummary>
      <div className="module-command-grid">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Palette className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">{t("Theme preferences")}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("Saved locally for")} {user?.name || t("your workspace")} {t("without changing shop records.")}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <SettingsIcon className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">{t("Same controls, new location")}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("Light, dark, liquid glass, classic and TweakCN themes work exactly as before.")}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      </WorkSummary>
      <div className="mt-6">
        <AppearanceSettingsPanel />
      </div>
    </>
  );
}
