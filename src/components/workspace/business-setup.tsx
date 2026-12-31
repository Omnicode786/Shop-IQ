"use client";
import { useEffect, useState } from "react";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { BUSINESS_CARDS } from "@/lib/workspace-display";
import type { BusinessType } from "@/lib/business-types";
import { useDisplayLanguage } from "./display-language";
import { WorkspaceIcon } from "./workspace-icons";
const main:BusinessType[]=["RESTAURANT","KIRYANA","RETAIL","WAREHOUSE"];
const extra:BusinessType[]=["WHOLESALE","APPAREL","ELECTRONICS"];
export function BusinessSetup({current,shop}:{current:BusinessType|null;shop:string}) {
  const {t}=useDisplayLanguage();
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const [choice,setChoice]=useState<BusinessType|null>(current),[saving,setSaving]=useState(false),[error,setError]=useState("");
  async function save(e:React.FormEvent) {
    e.preventDefault();
    if(!choice||saving)return;
    setSaving(true);setError("");
    try{
      const r=await fetch("/api/workspace",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessType:choice})});
      const json=await r.json();
      if(!r.ok || json.workspace?.businessType!==choice)throw Error("save");
      window.location.replace("/admin/dashboard");
    }catch{ setError(t("Could not save that choice. Please try again.","Intikhab save nahin hua. Dobara koshish karein."));setSaving(false); }
  }
  function option(type:BusinessType) {const c=BUSINESS_CARDS[type];const active=choice===type;
    return <label className={"sq-choice tone-"+c.tone+(active?" chosen":"")} key={type}>
      <input type="radio" name="businessType" value={type} checked={active} onChange={()=>setChoice(type)} disabled={saving}/>
      <span className="sq-choice-icon"><WorkspaceIcon name={c.icon} size={24}/></span><span><strong>{t(c.label,c.urdu)}</strong><small>{t(c.example,c.label)}</small></span>
      <span className="sq-radio" aria-hidden="true">{active&&<Check size={13}/>}</span>
    </label>;
  }
  return <form className="sq-setup" onSubmit={save}><span className="sq-kicker">{shop}</span>
    <h1>{t("What kind of business do you run?","Aap ka karobar kis qisam ka hai?")}</h1>
    <p className="sq-muted">{t("Choose once for your team. Only the everyday tools change.","Apni team ke liye chunain. Sirf roz ke tools badlenge.")}</p>
    <fieldset disabled={saving || !ready}><legend className="sr-only">{t("Business type","Karobar ki qisam")}</legend>
      <div className="sq-choices">{main.map(option)}</div>
      <details className="sq-extra-choices" open={current && extra.includes(current) ? true : undefined}><summary><ChevronDown size={17}/>{t("Other businesses","Doosray karobar")}</summary><div className="sq-choices">{extra.map(option)}</div></details>
    </fieldset>
    {current && current !== choice && <p className="sq-notice">{t("Existing records stay. Everyone in this shop will see the new workspace.","Purana hisab mehfooz rahe ga. Poori team ko naya workspace dikhe ga.")}</p>}
    {error&&<p role="alert" className="sq-error">{error}</p>}
    <button className="sq-submit" disabled={!ready||!choice||saving}>{saving?t("Saving…","Save ho raha hai…"):t("Open my workspace","Mera kaam kholein")}<ArrowRight size={18}/></button>
  </form>;
}

