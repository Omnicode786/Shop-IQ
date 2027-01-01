"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import {OriginEditor} from "@/components/workspace/origin-editor";
import {useState} from "react";import {useRouter} from "next/navigation";import {ArrowRight, Check, PackageCheck, Search} from "lucide-react";import {useDesk} from "./network";import css from "./desk.module.css";
type Line={productId:string;name:string;unit:string;ordered:number;received:number};type PO={id:string;no:string;supplier:string;items:Line[]};
export function PurchaseDelivery(){
  const {t:ui} = useDisplayLanguage();
 const [source,setSource]=useState<HTMLElement|null>(null),[notice,setNotice]=useState("");
 return <section className={css.panel+" mt-4 "+css.intake}><button type="button" aria-haspopup="dialog" className={css.intakeTrigger} onClick={e=>{setNotice("");setSource(e.currentTarget);}}><span className={css.sectionIcon}><PackageCheck size={19} aria-hidden="true"/></span><strong>{ui("Receive an existing order")}</strong><ArrowRight size={18} aria-hidden="true"/></button>{notice&&<p role="status" className={css.callout}>{ui(notice)}</p>}{source&&<DeliveryForm source={source} onDismiss={()=>setSource(null)} onSaved={setNotice}/>}</section>;
}
function DeliveryForm({source,onDismiss,onSaved}:{source:HTMLElement;onDismiss:()=>void;onSaved:(message:string)=>void}){
 const {t:ui} = useDisplayLanguage();
 const [saved,setSaved]=useState(false);
 const [q,setQ]=useState(""),[selected,setSelected]=useState<PO|null>(null),[values,setValues]=useState<Record<string,string>>({}),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const desk=useDesk<{orders:PO[]}>("/api/purchases/intake",q),router=useRouter();
 function choose(p:PO){setSelected(p);setValues(Object.fromEntries(p.items.map(i=>[i.productId,String(i.received)])));setMessage("");}
 async function receive(){
  if(!selected||busy)return;
  const actual=selected.items.map(l=>({productId:l.productId,quantity:Number(values[l.productId])}));
  if(selected.items.some((l,k)=>!values[l.productId]?.trim()||!Number.isInteger(actual[k].quantity)||actual[k].quantity<l.received||actual[k].quantity>l.ordered)){setMessage("Counts must be between the previous receipt and the quantity ordered.");return;}
  const complete=selected.items.every((l,k)=>actual[k].quantity===l.ordered);
  if(!complete&&selected.items.every((l,k)=>actual[k].quantity===l.received)){setMessage("No additional stock received.");return;}
  setBusy(true);setMessage("");
  try{const res=await fetch("/api/purchases/"+encodeURIComponent(selected.id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:complete?"RECEIVED":"PARTIAL",receivedTotals:actual})});const d=await res.json();if(!res.ok)throw new Error(d.error||"Unable to save receipt.");
    setSaved(true);onSaved("Receipt saved. Only the newly delivered units were added.");desk.refresh();router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:"No confirmation. Recheck this order before retrying.");}finally{setBusy(false);}
 }
 return <OriginEditor source={source} title={ui("Receive an existing order")} onDismiss={onDismiss} busy={busy} saved={saved} error={ui(message)}><form className={css.stack} onSubmit={e=>{e.preventDefault();void receive();}}><label className={css.field}>{ui("Find an open order")}<div className={css.search}><Search size={18} aria-hidden="true"/><input className={css.input} placeholder={ui("Order number or supplier")} value={q} maxLength={80} onChange={e=>setQ(e.target.value)}/></div></label>
 {desk.error&&<p className={css.error} role="alert">{ui(desk.error)}</p>}
 {desk.loading?<p className={css.muted}>{ui("Loading open orders…")}</p>:<div className={css.orderList} role="group" aria-label={ui("Find an open order")}>{!desk.data?.orders?.length&&<p className={css.muted}>{ui("No open orders found.")}</p>}{desk.data?.orders.map(p=><button type="button" disabled={busy} key={p.id} className={css.choice} aria-pressed={selected?.id===p.id} onClick={()=>choose(p)}><span><strong>{p.supplier}</strong><small>{p.no}</small></span><span className={css.chipBadge}>{selected?.id===p.id&&<Check size={14} aria-hidden="true"/>}</span></button>)}</div>}
 {selected&&<><p className={css.muted}>{ui("Enter the total delivered so far, including earlier deliveries. No second entry is needed in the godown.")}</p>
 {selected.items.map(l=><label key={l.productId} className={css.intakeLine}><span><strong>{l.name}</strong><small>{l.received} {ui("of")} {l.ordered} {l.unit} {ui("already received")}</small></span><input className={css.input} disabled={busy} inputMode="numeric" type="number" required min={l.received} max={l.ordered} value={values[l.productId]||""} onChange={e=>setValues(s=>({...s,[l.productId]:e.target.value}))}/></label>)}
 <button type="submit" disabled={busy} className={css.action}>{busy?ui("Saving…"):ui("Confirm received quantities")}</button></>}
 </form></OriginEditor>;
}
