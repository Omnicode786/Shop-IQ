"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gift, Ticket, Users, Check, Tag, Plus, Pencil, Search, Copy, CircleCheck } from "lucide-react";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { OriginEditor } from "@/components/workspace/origin-editor";
import { useOriginConfirm } from "@/components/workspace/origin-confirm";
import { Card } from "@/components/ui/card";
import "./growth.css";

type Member = { id:string;name:string;enrolled:boolean;marketing:boolean;balance:number };
type Info = { program:{reward:string;stamps:number;enabled:boolean}|null; customers:Member[]; offers:{id:string;title:string;body:string;endsAt:string}[] };
type Editing = { kind:"reward"|"offer"; source:HTMLElement };

export function GrowthDesk() {
  const {t:ui,language}=useDisplayLanguage();
  const [data,D]=useState<Info|null>(null),[err,E]=useState(""),[msg,M]=useState(""),[busy,B]=useState(false);
  const [q,Q]=useState(""),[term,T]=useState(""),[selected,S]=useState(""),[asked,A]=useState(false),[marketing,F]=useState(false);
  const [editing,setEditing]=useState<Editing|null>(null),[saved,setSaved]=useState(false);
  const seq=useRef(0),redeemRef=useRef<{key:string;id:string}|null>(null),lock=useRef(false);
  const {ask,confirmation}=useOriginConfirm();
  const load=useCallback(async()=>{
    const version=++seq.current;
    try { const r=await fetch("/api/growth?q="+encodeURIComponent(term),{cache:"no-store"});if(!r.ok)throw Error("Could not load. Try again.");const x=await r.json();if(version===seq.current)D(x);}
    catch(e){if(version===seq.current)E(String(e instanceof Error?e.message:e));}
  },[term]);
  const cancelPending=useCallback(()=>{++seq.current;},[]);
  useEffect(()=>{void load();return cancelPending;},[load,cancelPending]);
  const member=data?.customers.find(c=>c.id===selected);
  const reward=data?.program;
  const tReward=(reward:string,visits:number)=>language==="en"?reward+" after "+visits+" paid visits":visits+" paid visits ke baad "+reward;
  async function act(body:object,done:string){
    if(lock.current)return false;lock.current=true;B(true);E("");M("");
    try{const r=await fetch("/api/growth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}),a=await r.json();
      if(!r.ok)throw Error(a.error||"Try again.");M(done);await load();return true;}
    catch(e){E(e instanceof Error?e.message:"Try again.");return false;}
    finally{B(false);lock.current=false;}
  }
  function open(source:HTMLElement,kind:Editing["kind"]){E("");setSaved(false);setEditing({source,kind});}
  return <div className="growth-desk">
    {confirmation}
    <header className="growth-head"><span className="growth-icon"><Gift aria-hidden="true" size={25}/></span><div><small>{ui("Customers / Growth","Customers / Rewards")}</small><h1>{ui("Bring customers back")}</h1><p>{ui("Reward a return visit. Share offers only with permission.","Customers ko reward dein aur unki permission se offers share karein.")}</p></div></header>
    {err&&!editing&&<div role="alert" className="sq-error-message growth-message">{ui(err)} <button type="button" className="growth-outline" onClick={load}>{ui("Retry")}</button></div>}
    {msg&&<p role="status" className="sq-success-message growth-message"><CircleCheck size={18} aria-hidden="true"/>{ui(msg)}</p>}
    {!data?<p role="status">{ui("Loading rewards…","Rewards load ho rahe hain…")}</p>:<>
      <div className="growth-top">
        <Card className="growth-panel growth-program">
          <header><span className="growth-icon"><Gift size={19} aria-hidden="true"/></span><div><h2>{ui("Visit reward","Visit reward")}</h2><span className="growth-status" data-active={reward?.enabled===true}>{reward?.enabled?ui("Rewards on","Rewards on"):ui("Off · choose a reward","Off hai · reward choose karein")}</span></div></header>
          <div className="growth-reward"><strong>{reward?.reward??ui("Set your first reward","Pehla reward set karein")}</strong>{reward&&<p>{tReward(reward.reward,reward.stamps)}</p>}</div>
          <button type="button" className="growth-primary" onClick={e=>open(e.currentTarget,"reward")}><Pencil size={16} aria-hidden="true"/>{ui("Set up or edit reward","Reward set ya edit karein")}</button>
        </Card>
        <Card className="growth-panel growth-customers">
          <header><span className="growth-icon"><Users size={19} aria-hidden="true"/></span><div><h2>{ui("Customer rewards","Customer rewards")}</h2><p>{ui("Choose a customer","Customer select karein")}</p></div></header>
          <form className="growth-search-form" onSubmit={e=>{e.preventDefault();S("");T(q.trim());}}>
            <label><span className="sr-only">{ui("Search customers by name","Customer ka naam")}</span><span className="growth-search"><Search size={17} aria-hidden="true"/><input placeholder={ui("Search by name","Naam search karein")} value={q} onChange={e=>Q(e.target.value)}/></span></label>
            <button className="growth-outline" type="submit">{ui("Find","Search")}</button>
          </form>
          <label>{ui("Customer","Customer")}<select value={selected} onChange={e=>{S(e.target.value);A(false);F(false);redeemRef.current=null;}}><option value="">{ui("Choose a customer","Customer select karein")}</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {member&&<div className="growth-member">
            <h3>{member.name}</h3>
            {member.enrolled?<><div className="growth-progress"><Ticket size={20} aria-hidden="true"/><strong>{member.balance}</strong><span>{ui("stamps","stamps")}{reward?.enabled?" / "+reward.stamps:""}</span></div>
              {reward?.enabled&&<progress className="growth-meter" value={Math.min(member.balance,reward.stamps)} max={reward.stamps} aria-label={ui("Visit reward","Visit reward")}/>}
              <button type="button" className="growth-primary" disabled={busy||!reward?.enabled||member.balance<(reward?.stamps??Infinity)} onClick={async()=>{if(!redeemRef.current||redeemRef.current.id!==member.id)redeemRef.current={id:member.id,key:crypto.randomUUID()};if(await act({action:"redeem",customerId:member.id,requestId:redeemRef.current.key},"Reward redeemed. Hand it to the customer."))redeemRef.current=null;}}>{ui("Redeem reward","Reward dein")}</button>
              <div className="growth-permission"><span>{ui("Offer permission ·","Offers ki permission:")} {member.marketing?ui("Yes","Haan"):ui("No","Nahi")}</span><button className="growth-outline" disabled={busy} type="button" onClick={e=>ask(e.currentTarget,member.marketing?ui("Stop offers","Offers band karein"):ui("Customer asked to receive offers","Customer ne offers maange hain"),ui("Change this only at the customer’s request.","Sirf customer ke kehne par change karein."),ui("Confirm","Confirm"),()=>{void act({action:"consent",customerId:member.id,asked:true,allow:!member.marketing},"Permission updated.");})}>{member.marketing?ui("Stop offers","Offers band karein"):ui("Customer asked to receive offers","Customer ne offers maange hain")}</button></div>
            </>:<>
              <label className="growth-check"><input type="checkbox" checked={asked} onChange={e=>A(e.target.checked)}/>{ui("Customer agreed to join","Customer rewards join karna chahta hai")}</label>
              <label className="growth-check"><input type="checkbox" checked={marketing} onChange={e=>F(e.target.checked)}/>{ui("Also agreed to receive offers (optional)","Offers bhi receive karna chahta hai (optional)")}</label>
              <button className="growth-primary" type="button" disabled={busy||!asked||!reward?.enabled} onClick={()=>void act({action:"join",customerId:member.id,asked,marketing},"Customer joined.")}><Check size={17} aria-hidden="true"/>{ui("Enrol customer","Customer ko join karein")}</button>
            </>}
          </div>}
        </Card>
      </div>
      <Card className="growth-panel growth-offers">
        <header><span className="growth-icon"><Tag size={19} aria-hidden="true"/></span><div><h2>{ui("Offers","Offers")}</h2><p>{ui("Create a short offer. Nothing is sent automatically.","Offer banayein. Koi message apne aap nahi jayega.")}</p></div><button className="growth-primary" type="button" onClick={e=>open(e.currentTarget,"offer")}><Plus size={17} aria-hidden="true"/>{ui("Create offer")}</button></header>
        {!data.offers.length&&<p className="growth-empty">{ui("No offers yet.","Abhi koi offer nahi hai.")}</p>}
        <div className="growth-offer-grid">{data.offers.map(o=><article key={o.id} className="growth-offer">
          <h3>{o.title}</h3><p>{o.body}</p><small>{ui("Ends","Last date")} {new Date(o.endsAt).toLocaleDateString("en-PK")}</small>
          <footer><button type="button" className="growth-outline" disabled={!member?.marketing} onClick={async()=>{try{await navigator.clipboard.writeText(o.title+"\n"+o.body+"\n"+ui("Valid until")+" "+new Date(o.endsAt).toLocaleDateString("en-PK"));M("Offer copied for the selected customer. Nothing sent.");}catch{E("Copy unavailable on this browser.");}}}><Copy size={15} aria-hidden="true"/>{ui("Copy for opted-in customer","Permission wale customer ke liye copy")}</button>
            <button type="button" className="growth-outline" disabled={busy} onClick={e=>ask(e.currentTarget,ui("End offer","Offer band karein"),o.title,ui("End offer","Offer band karein"),()=>{void act({action:"archive",offerId:o.id},"Offer closed.");})}>{ui("End offer","Offer band karein")}</button>
          </footer></article>)}</div>
      </Card>
      {editing&&<OriginEditor source={editing.source} title={editing.kind==="reward"?ui("Set up or edit reward","Reward set ya edit karein"):ui("Create offer")} className="growth-editor" busy={busy} saved={saved} error={err?ui(err):undefined} onDismiss={()=>{setEditing(null);setSaved(false);E("");}}>
        {editing.kind==="reward"?<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await act({action:"program",reward:f.get("reward"),stamps:Number(f.get("stamps")),enabled:f.get("enabled")==="on"},"Reward saved."))setSaved(true);}}>
          <label>{ui("What will they get?","Reward mein kya milega?")}<input name="reward" minLength={2} maxLength={80} required placeholder={ui("e.g. A free cup of chai","Jaise aik cup chai free")} defaultValue={reward?.reward}/></label>
          <label>{ui("Paid visits needed","Kitni paid visits chahiye?")}<input type="number" min="2" max="50" required name="stamps" defaultValue={reward?.stamps??5}/></label>
          <label className="growth-check"><input type="checkbox" name="enabled" defaultChecked={reward?.enabled??true}/>{ui("Rewards on","Rewards on")}</label>
          <p>{ui("One paid bill linked to the customer earns a stamp after they join. Cancelled or unpaid bills do not count.","Join karne ke baad har paid bill par aik stamp milega. Cancelled ya unpaid bills count nahi honge.")}</p>
          <button type="submit" disabled={busy} className="growth-primary">{ui("Save reward","Reward save karein")}</button>
        </form>:<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);if(await act({action:"offer",title:f.get("title"),body:f.get("body"),days:Number(f.get("days"))},"Offer ready."))setSaved(true);}}>
          <label>{ui("Name","Naam")}<input name="title" required minLength={2} maxLength={80}/></label><label>{ui("Offer details")}<textarea rows={3} name="body" required minLength={3} maxLength={350}/></label>
          <label>{ui("Days valid","Kitne din valid hai?")}<input type="number" name="days" defaultValue={7} min="1" max="90" required/></label>
          <button className="growth-primary" type="submit" disabled={busy}>{ui("Save offer","Offer save karein")}</button>
        </form>}
      </OriginEditor>}
    </>}
  </div>;
}
