import { getServerCopy } from "@/lib/i18n/server";
import { ShieldCheck, Sparkles } from "lucide-react";
import { AssistantConsole } from "@/components/workspace/assistant-console";
import { SectionHeader } from "@/components/workspace/section-header";
import { Badge } from "@/components/ui/badge";

export default async function AssistantPage() {
  const t = await getServerCopy();
  return (
    <>
      <SectionHeader
        eyebrow={t("Gemini AI Agent")}
        title={t("ShopIQ Assistant")}
        description={t("A focused assistant workspace for live business questions, role-aware record search, operating jobs, and confirmation-gated database actions.")}
        action={
          <div className="flex flex-wrap gap-2">
            <Badge variant="success">
              <Sparkles className="mr-1 size-3" />{t("Live Gemini")}</Badge>
            <Badge variant="outline">
              <ShieldCheck className="mr-1 size-3" />{t("Role guarded")}</Badge>
          </div>
        }
      />

      <div className="mt-6 grid gap-4">
        <AssistantConsole />
      </div>
    </>
  );
}
