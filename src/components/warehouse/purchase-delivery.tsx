"use client";
import {useDisplayLanguage} from "@/components/workspace/display-language";
import {OriginPanel} from "@/components/workspace/workspace-motion";
import {useRef,useState} from "react";import {useRouter} from "next/navigation";import {PackageCheck} from "lucide-react";import {useDesk} from "./network";import css from "./desk.module.css";
type Line={productId:string;name:string;unit:string;ordered:number;received:number};type PO={id:string;no:string;supplier:string;items:Line[]};
export function PurchaseDelivery(){
  const {t:ui} = useDisplayLanguage();
 const [open,setOpen]=useState(false); const source=useRef<HTMLButtonElement>(null);
 return <section className={css.panel+" mt-4 p-3"}><button ref={source} aria-controls="intake-panel" className={css.secondary} aria-expanded={open} onClick={()=>setOpen(!open)}><PackageCheck size={17}/> {ui("Receive an existing order")}</button><OriginPanel id="intake-panel" source={source} open={open} onClose={()=>setOpen(false)}><DeliveryForm/></OriginPanel></section>;
}
function DeliveryForm(){
  const {t:ui} = useDisplayLanguage();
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
    setSelected(null);setMessage("Receipt saved. Only the newly delivered units were added.");desk.refresh();router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:"No confirmation. Recheck this order before retrying.");}finally{setBusy(false);}
 }
 return <div className={css.inset}><label className={css.field}>{ui("Find an open order")}<input className={css.input} placeholder={ui("Order number or supplier")} value={q} maxLength={80} onChange={e=>setQ(e.target.value)}/></label>
 {desk.error&&<p className={css.error} role="alert">{ui(desk.error)}</p>}
 {desk.loading?<p className={css.muted}>{ui("Loading open orders…")}</p>:<div className={css.toggle}>{!desk.data?.orders?.length&&<p className={css.muted}>{ui("No open orders found.")}</p>}{desk.data?.orders.map(p=><button disabled={busy} key={p.id} className={css.choice} aria-pressed={selected?.id===p.id} onClick={()=>choose(p)}>{p.supplier} · {p.no}</button>)}</div>}
 {selected&&<><p className={css.muted}>{ui("Enter the total delivered so far, including earlier deliveries. No second entry is needed in the godown.")}</p>
 {selected.items.map(l=><label key={l.productId} className={css.field}>{l.name} · {l.received} {ui("of")} {l.ordered} {l.unit} {ui("already received")}<input className={css.input} disabled={busy} inputMode="numeric" type="number" min={l.received} max={l.ordered} value={values[l.productId]||""} onChange={e=>setValues(s=>({...s,[l.productId]:e.target.value}))}/></label>)}
 <button disabled={busy} className={css.action} onClick={()=>void receive()}>{busy?ui("Saving…"):ui("Confirm received quantities")}</button></>}
 {message&&<p role="status" className={css.callout}>{ui(message)}</p>}</div>;
}
