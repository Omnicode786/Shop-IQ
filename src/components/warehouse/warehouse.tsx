"use client";
import { useSearchParams } from "next/navigation";
import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import { ArrowDownLeft,ArrowUpRight,ArrowLeftRight,Boxes,Check,ChevronDown,ClipboardList,MapPin,Search } from "lucide-react";
import { OriginEditor } from "@/components/workspace/origin-editor";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { PrintLink } from "@/components/printing/print-link";
import { FLOOR,kinds,type MoveKind } from "@/lib/warehouse/rules";
import type {DeskSnapshot,DeskProduct,Slip} from "@/lib/warehouse/types";
import {ApiFailure,keepPending,readPending,sendDesk,useDesk} from "./network";
import css from "./desk.module.css";
const labels:Record<MoveKind,string>={RECEIVE:"Receive",DISPATCH:"Dispatch",TRANSFER:"Transfer",COUNT:"Count"};
const icons={RECEIVE:ArrowDownLeft,DISPATCH:ArrowUpRight,TRANSFER:ArrowLeftRight,COUNT:ClipboardList};
type Ticket={kind:MoveKind;productId:string;quantity:number;requestId:string;from:string;to:string;note:string;expectedSourceQty?:number};
const at=(p:DeskProduct,id:string)=>id===FLOOR?p.stockQty-Object.values(p.balances).reduce((a,b)=>a+b,0):p.balances[id]||0;
export function Warehouse({base,mayWrite,who,first}:{base:string;mayWrite:boolean;who:string;first:MoveKind}){
  const {t:ui} = useDisplayLanguage();
  const {t}=useDisplayLanguage();
  const params=useSearchParams();
  const action=(k:MoveKind)=>t(labels[k],({RECEIVE:"Maal lein",DISPATCH:"Maal bhejein",TRANSFER:"Jagah badlein",COUNT:"Ginti karein"})[k]);
  const [q,setQ]=useState(""),[kind,setKind]=useState(first),[product,setProduct]=useState<DeskProduct|null>(null),[from,setFrom]=useState(FLOOR),[to,setTo]=useState(FLOOR),[qty,setQty]=useState("1"),[asPack,setAsPack]=useState(false),[note,setNote]=useState(""),[label,setLabel]=useState(""),[msg,setMsg]=useState(""),[save,setSave]=useState<Slip|null>(null),[busy,setBusy]=useState(false),[pending,setPending]=useState<Ticket|null>(null);
  const [locationSource,setLocationSource]=useState<HTMLElement|null>(null),[locationSaved,setLocationSaved]=useState(false),[locationError,setLocationError]=useState("");
  const lock=useRef(false),key="shopiq:pending-stock:"+who;
  const desk=useDesk<DeskSnapshot>("/api/warehouse",q),places=[{id:FLOOR,name:ui("Shop floor")},...(desk.data?.locations||[])],frozen=busy||!!pending;
  useEffect(()=>{setPending(readPending<Ticket>(key));},[key]);
  function applyMode(next:MoveKind){setKind(next);setMsg("");setAsPack(false);setQty(next==="COUNT"?"":"1");setSave(null);}
  function chooseMode(next:MoveKind){
    if(frozen||next===kind)return;
    applyMode(next);
    const url=new URL(window.location.href);url.searchParams.set("view",next.toLowerCase());
    window.history.replaceState(null,"",url.pathname+url.search+url.hash);
  }
  // Both sidebar links and the in-desk selector share the URL's mode.
  // Never change the displayed operation while a stock write is pending.
  const urlMode=(params.get("view")||"receive").toUpperCase() as MoveKind;
  const lastUrlMode=useRef(urlMode);
  useEffect(()=>{
    if(frozen||lastUrlMode.current===urlMode)return;
    lastUrlMode.current=urlMode;
    if(kinds.includes(urlMode)&&urlMode!==kind)applyMode(urlMode);
  },[urlMode,frozen,kind]);

  async function move(){
    if(lock.current||(!product&&!pending))return;
    if(!pending&&(!qty.trim()||!Number.isInteger(Number(qty))||Number(qty)<(kind==="COUNT"?0:1))){setMsg("Enter the number of units.");return;}
    if(!pending&&kind==="TRANSFER"&&from===to){setMsg("Choose a different destination.");return;}
    const n=Number(qty)*(asPack?(product?.packSize||1):1);
    const body=pending||{requestId:crypto.randomUUID(),kind,productId:product!.id,quantity:n,from,to,note,expectedSourceQty:kind==="COUNT"?at(product!,from):undefined};
    lock.current=true;setBusy(true);setMsg("");setPending(body);keepPending(key,body);
    try{const d=await sendDesk("/api/warehouse",body);setSave(d.slip);setPending(null);keepPending(key,null);setProduct(null);setQty(kind==="COUNT"?"":"1");setNote("");desk.refresh();}
    catch(e){const known=e instanceof ApiFailure&&[400,403,404,409,422].includes(e.status);
      if(known){setPending(null);keepPending(key,null);if(e instanceof ApiFailure&&e.status===409){setProduct(null);desk.refresh();}}
      setMsg(ui(e instanceof Error?e.message:"Could not confirm stock movement.")+(known?"":ui(" Retry the same movement.")));}
    finally{lock.current=false;setBusy(false);}
  }
  async function newLocation(){if(lock.current||!label.trim())return;lock.current=true;setBusy(true);setMsg("");setLocationError("");try{const data=await sendDesk("/api/warehouse",{kind:"LOCATION",name:label.trim()});setLocationSaved(true);setMsg(ui("Location ready: ") +data.location.name);desk.refresh();}catch(e){setLocationError(e instanceof Error?e.message:"Could not save location.");}finally{setBusy(false);lock.current=false;}}
  const selectLocation=(name:string,value:string,change:(id:string)=>void)=><label className={css.field}>{name}<select aria-label={name} className={css.select} value={value} disabled={frozen} onChange={e=>change(e.target.value)}>{places.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>;
  return <main className={css.desk}><header className={css.header}><div><p className={css.eyebrow}>{ui("Shop-IQ / Stock")}</p><h1 className={css.title}>{ui("Godown desk")}</h1></div><Link className={css.secondary} href={base+"/products"}><Boxes size={16} aria-hidden="true"/>{ui("Product register")}</Link></header>
    <div className={css.board}><section className={css.panel}><div className={css.inset}><h2 className={css.sectionTitle}><span className={css.sectionIcon}><Boxes size={19} aria-hidden="true"/></span>{t(" Stock on hand"," Maujooda stock")}</h2>
    <label className={css.field}>{t("Find stock","Stock dhoondein")}<div className={css.search}><Search size={18}/><input className={css.input} value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder={ui("Name, SKU or barcode")} /></div></label>
    {desk.error?<div role="alert" className={css.error}>{ui(desk.error)} <button className={css.link} onClick={desk.refresh}>{ui("Retry")}</button></div>:desk.loading&&!desk.data?<p role="status" className={css.muted}>{ui("Loading stock…")}</p>:<>
      <div className={css.grid}>{desk.data?.products.map(p=><button className={css.chip} key={p.id} disabled={frozen||desk.loading} aria-pressed={p.id===product?.id} onClick={()=>{setProduct(p);setAsPack(false);setSave(null);setMsg("");}}><div className={css.chipHead}><strong>{p.name}</strong><span className={css.chipBadge}>{p.id===product?.id&&<Check size={14} aria-hidden="true"/>}</span></div><div className={css.chipMeta}><span className={css.price}>{p.stockQty} {p.unit}</span><span className={css.small}>{p.sku}</span></div></button>)}</div>
      {!desk.data?.products.length&&<p className={css.empty}>{ui("No items found. Add an item in the product register first.")}</p>}</>}
    {mayWrite&&<button type="button" aria-haspopup="dialog" className={css.secondary} disabled={frozen} onClick={e=>{setLabel("");setLocationError("");setLocationSaved(false);setLocationSource(e.currentTarget);}}><MapPin size={17} aria-hidden="true"/> {ui("Add storage location")}</button>}
    {locationSource&&<OriginEditor source={locationSource} title={ui("Add storage location")} busy={busy} saved={locationSaved} error={ui(locationError)} onDismiss={()=>{setLocationSource(null);setLocationSaved(false);setLabel("");}}><form className={css.stack} onSubmit={e=>{e.preventDefault();void newLocation();}}><label className={css.field}>{ui("Location name")}<input aria-label={ui("Location name")} className={css.input} required value={label} maxLength={48} placeholder={ui("e.g. Rack A")} onChange={e=>setLabel(e.target.value)}/></label><button type="submit" className={css.action} disabled={frozen||!label.trim()}>{ui("Add")}</button></form></OriginEditor>}
    </div></section><section className={css.panel}><div className={css.inset}>
    {mayWrite&&<div className={css.segmented} role="group" aria-label={ui("Movement type")}>{kinds.map(k=>{const Icon=icons[k];return <button key={k} className={css.choice} aria-pressed={kind===k} disabled={frozen} onClick={()=>chooseMode(k)}><Icon size={16}/>{action(k)}</button>;})}</div>}
    {save&&<div role="status" className={css.callout}>{ui("Saved ·")} {save.quantity} {save.product.unit} · {save.product.name}<PrintLink kind="movement" className={css.inlinePrint} id={save.id} label={ui("Print stock slip")}/></div>}
    {product?<><div className={css.selectedHeader}><div><h2 className={css.strong}>{product.name}</h2><p className={css.muted}>{product.sku} · {product.stockQty} {product.unit} {ui("total")}</p></div><PrintLink kind="label" id={product.id} label={ui("Print label")}/></div>
      <details className={css.divider} open={!mayWrite||undefined}><summary className={css.disclosure}>{ui("Stock by location")}<ChevronDown size={16} aria-hidden="true"/></summary><ul className={css.list}>{places.filter(p=>p.id===FLOOR||at(product,p.id)>0).map(p=><li key={p.id} className={css.bar}>{p.name}<b>{at(product,p.id)} {product.unit}</b></li>)}</ul></details>
      {mayWrite&&<>{kind==="RECEIVE"?selectLocation(t("Receive into","Maal kahan aaya"),to,setTo):kind==="DISPATCH"?selectLocation(t("Dispatch from","Maal kahan se gaya"),from,setFrom):kind==="COUNT"?selectLocation(t("Count at","Kis jagah ginti hui"),from,setFrom):<div className={css.duo}>{selectLocation(ui("From"),from,setFrom)}{selectLocation(ui("To"),to,setTo)}</div>}
        <div className={css.duo}><label className={css.field}>{kind==="COUNT"?ui("Actual count"):ui("Quantity")}<input className={css.input} type="number" inputMode="numeric" step="1" min={kind==="COUNT"?0:1} max={10000000} value={qty} disabled={frozen} onChange={e=>setQty(e.target.value)}/></label><label className={css.field}>{ui("Unit")}<select className={css.select} disabled={frozen} value={asPack?"pack":"unit"} onChange={e=>setAsPack(e.target.value==="pack")}><option value="unit">{product.unit}</option>{(product.packSize||0)>1&&<option value="pack">{product.packUnit||ui("Pack")} ({product.packSize} {product.unit})</option>}</select></label></div>
        <details><summary className={css.disclosure}>{ui("Add note or reference")}<ChevronDown size={16} aria-hidden="true"/></summary><input className={css.input} aria-label={ui("Movement note")} value={note} disabled={frozen} maxLength={180} placeholder={ui("Delivery note or reason")} onChange={e=>setNote(e.target.value)}/></details>
        <p className={css.muted}>{kind==="RECEIVE"?ui("Adds physical stock only. Use Purchases for supplier bills."):kind==="DISPATCH"?ui("Sends goods out. This does not create a sale."):kind==="TRANSFER"?ui("Moves stock between locations. Total stays the same."):ui("Replaces this location’s balance with your physical count.")}</p>
      </>}
    </>:!save&&!pending&&<p className={css.empty}>{ui("Choose an item to")} {mayWrite?action(kind):ui("see its locations")}</p>}
    {msg&&<p role="status" className={css.callout}>{ui(msg)}</p>}
    {mayWrite&&(product||pending)&&<button className={css.action} disabled={busy} onClick={()=>void move()}>{busy?ui("Saving…"):pending?ui("Check last movement"):t("Save "+labels[kind].toLowerCase(),action(kind)+" · save karein")}</button>}
    </div></section></div>
    <details className={css.panel}><summary className={css.inset+" "+css.disclosure}><span><ClipboardList size={18} aria-hidden="true"/>{ui("Recent movements")}</span><ChevronDown size={16} aria-hidden="true"/></summary><div className={css.inset}>{!desk.data?.moves.length?<p className={css.empty}>{ui("No stock movements yet")}</p>:<ul className={css.list}>{desk.data.moves.map(m=><li className={css.line} key={m.id}><div><strong>{action(m.kind)} · {m.product.name}</strong><p className={css.muted}>{m.quantity} {m.product.unit} · {[m.fromName,m.toName].filter(Boolean).join(" → ")}</p></div><PrintLink kind="movement" id={m.id} label={ui("Slip")}/></li>)}</ul>}</div></details>
  </main>;
}
