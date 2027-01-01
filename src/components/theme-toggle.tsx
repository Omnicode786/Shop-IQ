"use client";

import { useDisplayLanguage } from "@/components/workspace/display-language";
import { MoonStar, SunMedium } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";

export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useDisplayLanguage();
  const { mounted, resolvedTheme, toggleTheme } = useTheme();
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      aria-label={isDark ? t("Switch to light mode", "Halka rang karein") : t("Switch to dark mode", "Gehra rang karein")}
      className={className}
    >
      {isDark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
    </Button>
  );
}
