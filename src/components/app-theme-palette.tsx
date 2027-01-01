"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { Palette } from "lucide-react";
import { useTheme, SHADCN_THEME_PRESETS, type ShadcnThemePreset } from "@/components/theme-provider";
import { cn } from "@/lib/utils";
export function AppThemePalette({ className }: { className?: string }) {
  const { t } = useDisplayLanguage();
  const { mounted, shadcnTheme, setShadcnTheme } = useTheme();
  return <label className={cn("glass-chip flex h-10 shrink-0 items-center gap-2 rounded-2xl px-3 text-sm", className)} title={t("Switch shadcn/tweakcn theme preset", "Rangon ka andaaz badlein")}><Palette className="h-4 w-4 text-primary" /><span className="hidden xl:inline text-muted-foreground">{t("Theme", "Theme")}</span><select value={mounted ? shadcnTheme : "original"} onChange={(event) => setShadcnTheme(event.target.value as ShadcnThemePreset)} className="max-w-[145px] bg-transparent text-sm font-medium outline-none sm:max-w-[180px]" aria-label={t("Application theme palette", "App ke rang")}>{SHADCN_THEME_PRESETS.map((option) => <option key={option.value} value={option.value}>{option.value === "original" ? t("Original", "Asli") : option.shortLabel}</option>)}</select></label>;
}
