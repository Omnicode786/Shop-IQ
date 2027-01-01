"use client";
import Link from "next/link";
import { CounterArt } from "./counter-art";
import { ArrowRight, ChevronRight } from "lucide-react";
import { BUSINESS_CARDS, navigationFor } from "@/lib/workspace-display";
import type { BusinessType } from "@/lib/business-types";
import { WorkspaceIcon } from "./workspace-icons";
import { useDisplayLanguage } from "./display-language";
export type HomeSignal = { label: string; urdu: string; value: number; icon: string; href: string };
const notes: Record<string, [string,string]> = {
  sale: ["Scan or find an item and make a bill", "Samaan chunain aur bill banayein"],
  stock: ["Find a product and its quantity", "Samaan aur miqdaar dekhein"],
  people: ["Find a customer account", "Gahak ka khata dekhein"],
  receive: ["Add incoming stock to a location", "Aane wala maal darj karein"],
  dispatch: ["Record stock leaving the godown", "Bheja hua maal darj karein"],
  transfer: ["Move items between locations", "Maal doosri jagah bhejein"],
  restaurant: ["Dine in or takeaway", "Table ya parcel ka order"],
  kitchen: ["See what needs cooking", "Dekhein kya pakana hai"],
  menu: ["Find dishes and prices", "Khanay aur qeemat dekhein"],
  payments: ["Record a payment", "Raqam darj karein"],
  truck: ["See who supplies your shop", "Supplier ki tafseel dekhein"],
  warehouse: ["Check stock by location", "Jagah ke hisab se maal dekhein"],
  bills: ["Look up a previous bill", "Pichla bill dekhein"]
};
export function BusinessHome({ role, kind, firstName, signals, date }: { role: string; kind: BusinessType | null; firstName: string; signals: HomeSignal[]; date: string }) {
  const { t } = useDisplayLanguage();
  const card = BUSINESS_CARDS[kind || "RETAIL"];
  const { root, actions } = navigationFor(kind,role);
  const [primary,...others] = actions;
  function hint(key:string) { const text=notes[key]; return text ? t(...text) : ""; }
  return <div className="sq-home">
    <div className="sq-page-mark"><span className="sq-dot" />{date}</div>
    <h1>{t("Assalam o alaikum","Assalam o alaikum")}{firstName ? ", "+firstName : ""}</h1>
    <p className="sq-muted">{t("What would you like to do?","Aaj kya karna hai?")}</p>
    {!kind && <p className="sq-notice">{t("Your owner can choose the business type. The regular tools are available.","Malik karobar ki qisam chun sakte hain. Abhi aam tools istemal karein.")}</p>}
    <div className="sq-action-grid">
      <Link className={"sq-primary tone-"+card.tone} href={root+primary.module}>
        <CounterArt kind={kind || "RETAIL"}/><div className="sq-action-art"><WorkspaceIcon name={primary.icon} size={38}/></div>
        <div><span className="sq-kicker">{t(card.label,card.urdu)}</span><h2>{t(primary.label,primary.urdu)}</h2><span className="sq-action-note">{hint(primary.icon)}</span></div><ArrowRight className="sq-action-arrow" size={22}/>
      </Link>
      {others.map(item=><Link key={item.module} className="sq-secondary surface-card" href={root+item.module}>
        <span className="sq-tile-icon"><WorkspaceIcon name={item.icon} size={22}/></span><div><h2>{t(item.label,item.urdu)}</h2><small>{hint(item.icon)}</small></div><ChevronRight size={17}/></Link>)}
    </div>
    <div className="sq-section-line"><h2>{t("At a glance","Aik nazar mein")}</h2><Link href={root+"overview"}>{t("See details","Tafseel dekhein")}<ArrowRight size={15}/></Link></div>
    <div className="sq-signals">{signals.map(s=><Link className="surface-card" data-attention={(s.icon === "stock" || s.icon === "kitchen") && s.value > 0 ? "needed" : undefined} key={s.label} href={root+s.href}><span className="sq-signal-icon"><WorkspaceIcon name={s.icon}/></span><div><span>{t(s.label,s.urdu)}</span><strong>{s.value.toLocaleString("en-PK")}</strong></div><ChevronRight size={15}/></Link>)}</div>
  </div>;
}

