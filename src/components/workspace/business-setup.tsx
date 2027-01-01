"use client";
import { useEffect, useRef, useState } from "react";

import { ArrowRight, Check, ChevronDown, Store } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { BUSINESS_CARDS } from "@/lib/workspace-display";
import type { BusinessType } from "@/lib/business-types";
import { useDisplayLanguage } from "./display-language";
import { WorkspaceIcon } from "./workspace-icons";
import { useOriginConfirm } from "./origin-confirm";
const main:BusinessType[]=["RESTAURANT","KIRYANA","RETAIL","WAREHOUSE"];
const extra:BusinessType[]=["WHOLESALE","APPAREL","ELECTRONICS"];
export function BusinessSetup({current,shop}:{current:BusinessType|null;shop:string}) {
  const {t}=useDisplayLanguage();
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const [choice,setChoice]=useState<BusinessType|null>(current),[saving,setSaving]=useState(false),[error,setError]=useState("");
  const [locked,setLocked]=useState(false);
  const submit=useRef<HTMLButtonElement>(null);
  const {ask,confirmation}=useOriginConfirm();
  function requestSave(e:React.FormEvent) {
    e.preventDefault();
    if(!choice||saving||current||locked||!submit.current)return;
    const picked=choice, card=BUSINESS_CARDS[picked];
    ask(submit.current, t(card.label,card.urdu), t("This choice cannot be changed later.","Baad mein business type change nahi ho sakti."), t("Continue","Aagay barhein"), ()=>{ void save(picked); });
  }
  async function save(picked:BusinessType) {
    if(saving||current||locked)return;
    setSaving(true);setError("");
    try{
      const r=await fetch("/api/workspace",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessType:picked})});
      if(r.status===409){
        setLocked(true);setSaving(false);
        setError(t("Business type has already been set and cannot be changed.","Business type pehle hi set ho chuki hai. Ab nahi badal sakte."));
        return;
      }
      const json=await r.json();
      if(!r.ok || json.workspace?.businessType!==picked)throw Error("save");
      window.location.replace("/admin/dashboard");
    }catch{ setError(t("Could not save that choice. Please try again.","Save nahi hua. Dobara try karein."));setSaving(false); }
  }
  const selected=choice ? BUSINESS_CARDS[choice] : null;
  function option(type:BusinessType) {const c=BUSINESS_CARDS[type];const active=choice===type;
    return <label className={"sq-choice tone-"+c.tone+(active?" chosen":"")} key={type}>
      <input type="radio" name="businessType" value={type} checked={active} onChange={()=>setChoice(type)} disabled={saving}/>
      <span className="sq-choice-icon"><WorkspaceIcon name={c.icon} size={25}/></span>
      <span className="sq-choice-copy"><strong>{t(c.label,c.urdu)}</strong><small>{t(c.example)}</small></span>
      <span className="sq-radio" aria-hidden="true"><Check size={15}/></span>
    </label>;
  }
  return <form className="sq-setup" onSubmit={requestSave}>
    <header className="sq-setup-heading">
      <span className="sq-setup-badge"><Store size={16} aria-hidden="true"/>{shop}</span>
      <h1>{t("What kind of business do you run?","Aap ka business kya hai?")}</h1>
      <p className="sq-muted">{t("Choose your business once. Your workspace will be set up for it.","Apna business ek baar select karein. Usi ke hisaab se tools milenge.")}</p>
    </header>
    <Card className="sq-setup-panel">
      <fieldset disabled={saving || !ready || !!current || locked}><legend className="sq-setup-legend">{t("Common businesses","Aam business")}</legend>
        <div className="sq-choices">{main.map(option)}</div>
        <details className="sq-extra-choices" open={current && extra.includes(current) ? true : undefined}>
          <summary>{t("Other businesses","Doosray business")}<ChevronDown size={18} aria-hidden="true"/></summary>
          <div className="sq-choices">{extra.map(option)}</div>
        </details>
      </fieldset>
      {error&&<p role="alert" className="sq-error">{error}{locked&&<> <Link href="/admin/dashboard">{t("Open my workspace","Workspace kholein")}</Link></>}</p>}
      <footer className="sq-setup-footer">
        <div className="sq-choice-summary" aria-live="polite">
          {selected?<><span className={"sq-choice-icon tone-"+selected.tone}><WorkspaceIcon name={selected.icon} size={21}/></span><span><small>{t("Selected business","Chuna hua business")}</small><strong>{t(selected.label,selected.urdu)}</strong></span></>:<><span className="sq-choice-icon"><Store size={20} aria-hidden="true"/></span><span>{t("Choose a business to continue","Aagay jaane ke liye apna business chunein")}</span></>}
        </div>
        <button ref={submit} className="sq-submit" disabled={!ready||!choice||saving||!!current||locked}>{saving?t("Saving…","Save ho raha hai…"):t("Open my workspace","Workspace kholein")}<ArrowRight size={18} aria-hidden="true"/></button>
      </footer>
    </Card>
    {confirmation}
  </form>;
}
