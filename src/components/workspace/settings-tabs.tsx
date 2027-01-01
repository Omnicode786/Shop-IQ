"use client";
import { useDisplayLanguage } from "@/components/workspace/display-language";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Check, Layers3, Monitor, MoonStar, Palette, Sparkles, Store, SunMedium } from "lucide-react";
import {
  SHADCN_THEME_PRESETS,
  type ShadcnThemePreset,
  type ThemeSetting,
  type UiMode,
  useTheme
} from "@/components/theme-provider";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type SettingsTab = "profile" | "appearance";

const displayModes = [
  { value: "system" as ThemeSetting, label: "System", description: "Match your device", roman: "Device ke jaisa", icon: Monitor },
  { value: "light" as ThemeSetting, label: "Light", description: "Bright and clear", roman: "Light screen", icon: SunMedium },
  { value: "dark" as ThemeSetting, label: "Dark", description: "Less screen glare", roman: "Kam screen light", icon: MoonStar }
];

const uiModes = [
  { value: "glass" as UiMode, label: "Liquid glass", description: "Soft, translucent surfaces", roman: "Soft glass look", icon: Sparkles },
  { value: "classic" as UiMode, label: "Classic", description: "Solid, simple surfaces", roman: "Simple solid look", icon: Layers3 }
];

export function SettingsTabs({ profilePanel }: { profilePanel: ReactNode }) {
  const { t } = useDisplayLanguage();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const tabs = [
    { value: "profile" as const, label: t("Profile"), description: t("Shop identity"), icon: Store },
    { value: "appearance" as const, label: t("Appearance"), description: t("Themes and modes"), icon: Palette }
  ];

  return (
    <div className="space-y-5">
      <Card className="sq-settings-tabs">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.value, Icon=tab.icon;
          return <button key={tab.value} type="button" onClick={() => setActiveTab(tab.value)} aria-pressed={isActive}
            className={cn("sq-settings-tab",isActive&&"is-current")}>
            <span className="sq-settings-tab-icon"><Icon size={20} aria-hidden="true"/></span>
            <span className="sq-settings-tab-label"><strong>{tab.label}</strong><small>{tab.description}</small></span>
            <span className="sq-theme-check" aria-hidden="true"><Check size={14}/></span>
          </button>;
        })}
      </Card>
      {activeTab === "profile" ? profilePanel : <AppearanceSettingsPanel />}
    </div>
  );
}

export function AppearanceSettingsPanel() {
  const { t } = useDisplayLanguage();
  const { mounted, theme, resolvedTheme, uiMode, shadcnTheme, setTheme, setUiMode, setShadcnTheme } = useTheme();
  const activeTheme = mounted ? theme : "system";
  const activeResolvedTheme = mounted ? resolvedTheme : "light";
  const activeUiMode = mounted ? uiMode : "glass";
  const activePreset = mounted ? shadcnTheme : "original";

  return (
    <div className="sq-appearance">
      <Card className="sq-display-panel">
        <header className="sq-appearance-heading">
          <div><h2>{t("Appearance")}</h2><p>{t("Saved on this device","Is device par save hai")}</p></div>
          <span className="sq-settings-tab-icon"><Palette size={21} aria-hidden="true"/></span>
        </header>
        <div className="sq-display-groups">
          <section className="sq-display-group" aria-labelledby="sq-color-title">
            <div className="sq-display-title"><h3 id="sq-color-title">{t("Color mode")}</h3><span>{t(activeResolvedTheme === "light" ? "Light" : "Dark")}</span></div>
            <div className="sq-display-mode-grid">
              {displayModes.map(mode=><ThemeChoice key={mode.value} icon={mode.icon} kind={mode.value}
                label={t(mode.label)} description={t(mode.description,mode.roman)} active={activeTheme===mode.value}
                ready={mounted} onClick={()=>setTheme(mode.value)}/>)}
            </div>
          </section>
          <section className="sq-display-group" aria-labelledby="sq-surface-title">
            <div className="sq-display-title"><h3 id="sq-surface-title">{t("UI mode")}</h3><span>{t(activeUiMode==="glass"?"Liquid glass":"Classic")}</span></div>
            <div className="sq-surface-mode-grid">
              {uiModes.map(mode=><ThemeChoice key={mode.value} icon={mode.icon} kind={mode.value}
                label={t(mode.label)} description={t(mode.description,mode.roman)} active={activeUiMode===mode.value}
                ready={mounted} onClick={()=>setUiMode(mode.value)}/>)}
            </div>
          </section>
        </div>
      </Card>
      <Card className="sq-preset-panel">
        <header className="sq-appearance-heading">
          <div><h2>{t("Theme preset")}</h2><p>{t("Choose your favorite look","Apni pasand ka look chunein")}</p></div>
        </header>
        <div className="sq-preset-grid">
          {SHADCN_THEME_PRESETS.map(preset=><PresetChoice key={preset.value} preset={preset} active={activePreset===preset.value} ready={mounted}
            onClick={()=>setShadcnTheme(preset.value)}/>)}
        </div>
      </Card>
    </div>
  );
}

function ThemeChoice({icon:Icon,kind,label,description,active,ready,onClick}:{
  icon:typeof Monitor; kind:ThemeSetting|UiMode; label:string; description:string; active:boolean; ready:boolean; onClick:()=>void;
}) {
  return <button type="button" aria-pressed={active} disabled={!ready} className={cn("sq-theme-choice",active&&"is-current")} onClick={onClick}>
    <span className="sq-mode-preview" data-sample={kind} aria-hidden="true"><span className="sq-mode-window"><i/><i/><i/></span><Icon size={17}/></span>
    <span className="sq-theme-copy"><strong>{label}</strong><small>{description}</small></span>
    <span className="sq-theme-check" aria-hidden="true"><Check size={14}/></span>
  </button>;
}

// Decorative miniatures of the built-in looks (not fake data or separate themes).
const palette:Record<ShadcnThemePreset,string[]>={
  original:["#24242c","#f0f1f4","#ff3d1a","#c3d5ee"],
  "tweakcn-claude":["#32261f","#fbf4e8","#c67141","#ebc993"],
  "tweakcn-supabase":["#142b25","#f0f8f5","#1c9269","#75d5ae"],
  "tweakcn-claymorphism":["#392c62","#f8f4ff","#9174de","#f6cade"],
  "tweakcn-brutalist":["#18181b","#ffffff","#f2cd3d","#6ea9ed"]
};

function PresetChoice({preset,active,ready,onClick}:{
  preset:(typeof SHADCN_THEME_PRESETS)[number];active:boolean;ready:boolean;onClick:()=>void;
}) {
  const {t}=useDisplayLanguage();
  const [nav,canvas,accent,detail]=palette[preset.value];
  const appearance={"--sample-nav":nav,"--sample-canvas":canvas,"--sample-accent":accent,"--sample-detail":detail} as CSSProperties;
  const labels: Record<ShadcnThemePreset,[string,string]> = {
    original:["Original ShopIQ colors","ShopIQ ke original colors"],"tweakcn-claude":["Warm earth tones","Warm colors"],
    "tweakcn-supabase":["Fresh green","Green look"],"tweakcn-claymorphism":["Soft pastel colors","Soft pastel colors"],
    "tweakcn-brutalist":["Bold contrast","Bold contrast"]
  };
  return <button type="button" aria-pressed={active} disabled={!ready} className={cn("sq-preset-choice",active&&"is-current")} onClick={onClick}>
    <span className="sq-preset-preview" data-sample={preset.value} style={appearance} aria-hidden="true">
      <span className="sq-sample-rail"><i/><i/><i/><i/></span>
      <span className="sq-sample-body"><i/><span><i/><i/></span><span><i/><i/><i/></span></span>
    </span>
    <span className="sq-theme-copy"><strong>{preset.label}</strong><small>{t(...labels[preset.value])}</small></span>
    <span className="sq-theme-check" aria-hidden="true"><Check size={14}/></span>
  </button>;
}
