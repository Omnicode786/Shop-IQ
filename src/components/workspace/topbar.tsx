"use client";
import Link from "next/link";
import { useState } from "react";
import { Languages, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import type { BusinessType } from "@/lib/business-types";
import { BUSINESS_CARDS } from "@/lib/workspace-display";
import { useDisplayLanguage } from "./display-language";
import { WorkspaceIcon } from "./workspace-icons";
import { toast } from "@/lib/toast";
export function Topbar({ role, name, root, kind }: { role: string; name: string; root: string; kind: BusinessType | null }) {
  const { t, language, toggle } = useDisplayLanguage();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!r.ok) throw new Error("logout");
      router.replace("/login"); router.refresh();
    } catch {
      toast.error(t("Could not sign out. Try again.", "Sign out nahin hua. Dobara karein.")); setBusy(false);
    }
  }
  const card = kind && BUSINESS_CARDS[kind];
  return <header className="sq-top">
    <Link className="sq-shop-link" href={root+"dashboard"}><span className="sq-shop-mark"><WorkspaceIcon name={card?.icon || "retail"} size={18} /></span>
      <span className="sq-shop-copy"><b>{name}</b><small>{card ? t(card.label,card.urdu) : t("Shop workspace","Dukaan")}</small></span></Link>
    <div className="sq-tools">
      <button className="sq-language" type="button" onClick={toggle} title="Change navigation language" aria-label={t("Navigation language: English. Switch to Roman Urdu","Navigation ki zaban: Roman Urdu. English karein")}>
        <Languages size={17} aria-hidden="true"/><span>{language === "en" ? "Roman Urdu" : "English"}</span>
      </button>
      <Link className="sq-settings" href={root+"settings"} title={t("Settings","Settings")} aria-label={t("Settings","Settings")}><WorkspaceIcon name="settings" size={19}/></Link>
      <button type="button" aria-label={t("Sign out","Sign out karein")} title={t("Sign out","Sign out karein")} onClick={logout} disabled={busy}><LogOut size={18} aria-hidden="true"/></button>
    </div>
  </header>;
}

