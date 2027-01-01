"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";

import { useEffect, useState } from "react";
import { Activity, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { AiAvailability } from "@/lib/ai/pilot-safety";

export function AiUsagePanel() {
  const { t } = useDisplayLanguage();
  const [usage, setUsage] = useState<AiAvailability | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/ai/usage", { cache: "no-store", signal: controller.signal });
        const data = await response.json().catch(() => null);
        if (alive && response.ok) setUsage(data);
        else if (alive) setUsage(null);
      } catch {
        if (alive) setUsage(null);
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(load, 20_000);
    return () => {
      alive = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  if (loading && !usage) {
    return <Card><CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> {t("Checking assistant availability...")}</CardContent></Card>;
  }

  if (!usage) return null;
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2"><Activity className="size-4 text-primary" /><span className="text-sm font-semibold">{t("Assistant availability")}</span></div>
        <Badge variant={usage.state === "available" ? "success" : "warning"}>
          {usage.state === "available" ? t("Available") : usage.state === "busy" ? t("Temporarily busy") : t("Unavailable")}
        </Badge>
      </CardContent>
    </Card>
  );
}
