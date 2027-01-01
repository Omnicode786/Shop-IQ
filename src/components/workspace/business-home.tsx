"use client";
import Link from "next/link";
import { CounterArt } from "./counter-art";
import { ArrowRight, CalendarDays, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { BUSINESS_CARDS, navigationFor } from "@/lib/workspace-display";
import type { BusinessType } from "@/lib/business-types";
import { WorkspaceIcon } from "./workspace-icons";
import { useDisplayLanguage } from "./display-language";
export type HomeSignal = { label: string; urdu: string; value: number; icon: string; href: string };
const notes: Record<string, [string,string]> = {
  sale: ["Scan or find an item and make a bill", "Item chunein aur bill banayein"],
  stock: ["Find a product and its quantity", "Item aur stock dekhein"],
  people: ["Find a customer account", "Customer ka account dekhein"],
  receive: ["Add incoming stock to a location", "Aane wala maal save karein"],
  dispatch: ["Record stock leaving the godown", "Bheja hua maal save karein"],
  transfer: ["Move items between locations", "Stock doosri jagah bhejein"],
  restaurant: ["Dine in or takeaway", "Table ya parcel ka order"],
  kitchen: ["See what needs cooking", "Dekhein kya pakana hai"],
  menu: ["Find dishes and prices", "Dishes aur prices dekhein"],
  payments: ["Record a payment", "Payment save karein"],
  truck: ["See who supplies your shop", "Supplier ki details dekhein"],
  warehouse: ["Check stock by location", "Har jagah ka stock dekhein"],
  bills: ["Look up a previous bill", "Pichla bill dekhein"]
};
export function BusinessHome({ role, kind, firstName, signals, date }: { role: string; kind: BusinessType | null; firstName: string; signals: HomeSignal[]; date: string }) {
  const { t } = useDisplayLanguage();
  const card = BUSINESS_CARDS[kind || "RETAIL"];
  const { root, actions } = navigationFor(kind,role);
  const [primary,...others] = actions;
  function hint(key:string) { const text=notes[key]; return text ? t(...text) : ""; }
  return <div className="sq-home">
    <header className="sq-home-heading">
      <div>
        <div className="sq-page-mark"><span className="sq-dot" />{t(card.label,card.urdu)}</div>
        <h1>{t("Assalam o alaikum","Assalam o alaikum")}{firstName ? ", "+firstName : ""}</h1>
        <p className="sq-muted">{t("What would you like to do?","Aaj kya karna hai?")}</p>
      </div>
      <span className="sq-date"><CalendarDays size={16} aria-hidden="true"/><span>{date}</span></span>
    </header>
    {!kind && <p className="sq-notice">{t("Your owner can choose the business type. The regular tools are available.","Owner business type select kar sakte hain. Tab tak aam tools use karein.")}</p>}
    <section className="sq-home-section" aria-labelledby="sq-daily-heading">
      <div className="sq-section-line"><h2 id="sq-daily-heading">{t("Your everyday tools","Roz ke kaam")}</h2></div>
      <div className="sq-action-grid">
        <Link className={"sq-primary tone-"+card.tone} href={root+primary.module}>
          <CounterArt kind={kind || "RETAIL"}/>
          <span className="sq-action-art"><WorkspaceIcon name={primary.icon} size={30}/></span>
          <div className="sq-primary-copy"><h2>{t(primary.label,primary.urdu)}</h2><span className="sq-action-note">{hint(primary.icon)}</span></div>
          <span className="sq-primary-arrow"><ArrowRight className="sq-action-arrow" size={22} aria-hidden="true"/></span>
        </Link>
        {others.map(item=><Link key={item.module} className="sq-secondary surface-card" href={root+item.module}>
          <span className="sq-tile-icon"><WorkspaceIcon name={item.icon} size={23}/></span><div className="sq-secondary-copy"><h2>{t(item.label,item.urdu)}</h2><small>{hint(item.icon)}</small></div><ChevronRight size={19} aria-hidden="true"/>
        </Link>)}
      </div>
    </section>
    <section className="sq-home-section sq-overview-section" aria-labelledby="sq-glance-heading">
      <div className="sq-section-line"><h2 id="sq-glance-heading">{t("At a glance","Ek nazar mein")}</h2><Link href={root+"overview"}>{t("See details","Details dekhein")}<ArrowRight size={15} aria-hidden="true"/></Link></div>
      <Card className="sq-signals-panel">
        <div className="sq-signals">{signals.map(s=><Link data-attention={(s.icon === "stock" || s.icon === "kitchen") && s.value > 0 ? "needed" : undefined} key={s.label} href={root+s.href}>
          <span className="sq-signal-icon"><WorkspaceIcon name={s.icon}/></span><div className="sq-signal-copy"><span>{t(s.label,s.urdu)}</span><strong>{s.value.toLocaleString("en-PK")}</strong></div><ChevronRight size={17} aria-hidden="true"/>
        </Link>)}</div>
      </Card>
    </section>
  </div>;
}
