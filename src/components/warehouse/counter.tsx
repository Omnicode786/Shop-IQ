"use client";
import { useEffect,useRef,useState } from "react";
import Link from "next/link";
import { Banknote, Check, CheckCircle2, ChevronDown, ReceiptText, Minus, Plus, ScanLine, Search, ShoppingBasket } from "lucide-react";
import { useDisplayLanguage } from "@/components/workspace/display-language";
import { PrintLink } from "@/components/printing/print-link";
import type { CounterLine,DeskProduct } from "@/lib/warehouse/types";
import { quoteUnit } from "@/lib/warehouse/quote";
import { pkr } from "@/lib/warehouse/rules";
import { ApiFailure,keepPending,readPending,sendDesk,useDesk } from "./network";
import css from "./desk.module.css";
type Cart={productId:string;name:string;unit:string;quantity:number;price:number;limit:number};
type Pending={requestId:string;customerId?:string;lines:CounterLine[]};
function onFloor(p:DeskProduct){return p.stockQty-Object.values(p.balances).reduce((s,b)=>s+b,0);}
function quoted(p:DeskProduct){try{return quoteUnit(p.salePrice,p.discountRate,p.taxRate).payable;}catch{return null;}}
export function Counter({who,base}:{who:string;base:string}){
  const {t:ui} = useDisplayLanguage();
  const {t}=useDisplayLanguage();
  const [customer,setCustomer]=useState<{id:string;name:string}|null>(null),[queryCustomer,setQueryCustomer]=useState(""),[people,setPeople]=useState<{id:string;name:string}[]>([]);
  useEffect(()=>{const ctl=new AbortController();if(queryCustomer.trim().length<2){setPeople([]);return;}const timer=setTimeout(async()=>{try{const res=await fetch("/api/counter/customers?q="+encodeURIComponent(queryCustomer),{signal:ctl.signal,cache:"no-store"});if(res.ok){const d=await res.json();if(!ctl.signal.aborted)setPeople(d.customers);}}catch{/* No stale results; cash without a customer remains available. */}},180);return()=>{ctl.abort();clearTimeout(timer);};},[queryCustomer]);
  const [q,setQ]=useState(""),[cart,setCart]=useState<Cart[]>([]),[message,setMessage]=useState(""),[pending,setPending]=useState<Pending|null>(null);
  const [receipt,setReceipt]=useState<{id:string;total:number;receiptNo:string;status:string}|null>(null),[busy,setBusy]=useState(false),lock=useRef(false),scan=useRef(false);
  const shelf=useDesk<{products:DeskProduct[]}>("/api/counter",q),storage="shopiq:pending-cash:"+who;
  useEffect(()=>{setPending(readPending<Pending>(storage));},[storage]);
  // Follow the actual navigation height (including safe area and long translated labels),
  // so the mobile payment card cannot sit behind the bottom navigation.
  const deskRoot=useRef<HTMLElement>(null);
  useEffect(()=>{const nav=document.querySelector<HTMLElement>(".sq-tabs");if(!nav)return;const sync=()=>deskRoot.current?.style.setProperty("--desk-nav-offset",nav.getBoundingClientRect().height+"px");sync();const observer=new ResizeObserver(sync);observer.observe(nav);return()=>observer.disconnect();},[]);
  const amount=cart.reduce((a,l)=>a+l.price*l.quantity,0),frozen=!!pending||busy;
  function add(p:DeskProduct){
    if(frozen)return; const price=quoted(p),limit=onFloor(p);if(price===null||limit<1)return;
    setReceipt(null);setMessage("");
    setCart(lines=>{const row=lines.find(l=>l.productId===p.id);if(!row)return lines.length>=80?lines:[...lines,{productId:p.id,name:p.name,unit:p.unit,quantity:1,price,limit}];
      return lines.map(l=>l.productId===p.id?{...l,price,limit,quantity:Math.min(l.quantity+1,limit,100000)}:l);});
  }
  async function scanItem(){
    if(!q.trim()||scan.current||frozen)return;scan.current=true;
    try{const res=await fetch("/api/counter?q="+encodeURIComponent(q.trim()),{cache:"no-store"});const d=await res.json();if(!res.ok)throw Error(d.error||"Could not look up barcode.");
      const p=(d.products as DeskProduct[]).find(x=>x.barcode===q.trim()||x.sku===q.trim());
      if(p&&onFloor(p)>0&&quoted(p)!==null){add(p);setQ("");}else setMessage("No available item with that exact code. Try its name.");
    }catch{setMessage("Could not check barcode. Try again.");}finally{scan.current=false;}
  }
  async function pay(){
    if(lock.current||(!pending&&!cart.length))return;lock.current=true;setBusy(true);setMessage("");
    const body=pending||{requestId:crypto.randomUUID(),customerId:customer?.id,lines:cart.map(l=>({productId:l.productId,quantity:l.quantity,expectedPaisa:l.price}))};
    setPending(body);keepPending(storage,body);
    try{const d=await sendDesk("/api/counter",body);setReceipt(d.receipt);setCart([]);setCustomer(null);setQueryCustomer('');setPending(null);keepPending(storage,null);setQ("");shelf.refresh();}
    catch(e){
      const deterministic=e instanceof ApiFailure&&[400,403,404,409,422].includes(e.status);
      if(deterministic){setPending(null);keepPending(storage,null);shelf.refresh();}
      setMessage(ui(e instanceof Error?e.message:"No receipt confirmation received.")+(deterministic?"":ui(" Retry this bill to check it safely.")));
    }finally{setBusy(false);lock.current=false;}
  }
  return <main className={css.desk} ref={deskRoot}><header className={css.header}><div><p className={css.eyebrow}>{ui("Shop-IQ / Sale")}</p><h1 className={css.title}>{t("Quick counter","Naya bill")}</h1></div><Link href={base+"/billing"} className={css.secondary}><ReceiptText size={16} aria-hidden="true"/>{ui("Udhaar & full billing")}</Link></header>
    <div className={css.board}><section className={css.panel}><div className={css.inset}><label className={css.field}>{t("Find an item","Item dhoondein")}<div className={css.search}><ScanLine size={18}/><input className={css.input} value={q} placeholder={t("Scan barcode or type a name","Barcode scan ya naam likhein")} maxLength={100} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();void scanItem();}}}/></div></label>
    {shelf.error?<div className={css.error} role="alert">{ui(shelf.error)} <button className={css.link} onClick={shelf.refresh}>{ui("Retry")}</button></div>:shelf.loading&&!shelf.data?<p className={css.muted} role="status">{ui("Finding items…")}</p>:<div className={css.grid}>{shelf.data?.products.map(p=>{const rate=quoted(p), inBill=cart.find(l=>l.productId===p.id)?.quantity||0;return <button data-in-bill={inBill||undefined} className={css.chip} key={p.id} disabled={frozen||shelf.loading||onFloor(p)<1||rate===null} onClick={()=>add(p)}><div className={css.chipHead}><strong>{p.name}</strong><span className={css.chipBadge}>{inBill>0?<><Check size={14} aria-hidden="true"/>{inBill}</>:<Plus size={15} aria-hidden="true"/>}</span></div><div className={css.chipMeta}><span className={css.price}>{rate===null?ui("Check price"):pkr(rate/100)}</span><span className={css.small}>{onFloor(p)} {p.unit} {ui("on floor")}</span></div></button>;})}</div>}
    {!shelf.loading&&!shelf.error&&!shelf.data?.products.length&&<p className={css.empty}><Search size={18} className="mx-auto mb-1"/>{ui("No items found. Try a name or barcode.")}</p>}
    </div></section><div className={css.billColumn}><section className={css.panel}><div className={css.inset}><h2 className={css.sectionTitle}><span className={css.sectionIcon}><ShoppingBasket size={19} aria-hidden="true"/></span>{t(" Current bill"," Abhi ka bill")}</h2>
    {receipt&&<div className={css.callout} role="status"><CheckCircle2 size={18} className="inline me-1"/>{receipt.status==="PAID"?ui("Cash sale saved"):ui("Receipt found: ")+receipt.status} · {pkr(receipt.total)}<PrintLink kind="invoice" className={css.inlinePrint} id={receipt.id} label={ui("Print receipt")}/></div>}
    {!cart.length&&!pending&&!receipt&&<p className={css.empty}>{t("Tap an item to start a bill","Bill banane ke liye item chunein")}</p>}
    <ul className={css.list}>{cart.map(l=><li className={css.line} key={l.productId}><div className={css.lineIdentity}><strong>{l.name}</strong><div className={css.small}>{pkr(l.price/100)} / {l.unit}</div></div><div className={css.quantityStepper}><button className={css.mini} disabled={frozen} aria-label={ui("Remove one ")+l.name} onClick={()=>setCart(cs=>cs.map(x=>x.productId===l.productId?{...x,quantity:x.quantity-1}:x).filter(x=>x.quantity>0))}><Minus size={16}/></button><input aria-label={ui("Quantity for ")+l.name} title={ui("Type the quantity")} className={css.stepQty} type="number" inputMode="numeric" min={1} max={Math.min(l.limit,100000)} value={l.quantity} disabled={frozen} onFocus={e=>e.currentTarget.select()} onChange={e=>{const val=Math.max(1,Math.min(Math.floor(Number(e.target.value)||1),l.limit,100000));setCart(cs=>cs.map(x=>x.productId===l.productId?{...x,quantity:val}:x));}}/><button className={css.mini} disabled={frozen||l.quantity>=Math.min(l.limit,100000)} aria-label={ui("Add one ")+l.name} onClick={()=>setCart(cs=>cs.map(x=>x.productId===l.productId?{...x,quantity:x.quantity+1}:x))}><Plus size={16}/></button></div></li>)}</ul>
    {!!cart.length&&<details className={css.divider}><summary className={css.disclosure}>{customer?customer.name:t("Add a customer for rewards","Rewards ke liye customer chunein")}<ChevronDown size={16} aria-hidden="true"/></summary><div className={css.stack}>{customer?<button className={css.secondary} disabled={frozen} onClick={()=>{setCustomer(null);setQueryCustomer("");}}>{ui("Use walk-in instead")}</button>:<><input className={css.input} disabled={frozen} aria-label={ui("Find customer")} placeholder={ui("Type at least 2 letters")} value={queryCustomer} maxLength={80} onChange={e=>{setPeople([]);setQueryCustomer(e.target.value);}}/>{people.map(c=><button key={c.id} disabled={frozen} className={css.secondary} onClick={()=>{setCustomer(c);setQueryCustomer("");}}>{c.name}</button>)}</>}</div></details>}
    {message&&<p role="alert" className={css.error}>{ui(message)}</p>}
    {pending&&!busy&&<p className={css.muted}>{ui("An earlier cash bill is awaiting confirmation. Do not collect cash again.")}</p>}
    </div></section>
    {(cart.length>0||pending)&&<section className={css.checkout+" "+css.panel} aria-label={ui("Total")}>
    {!!cart.length&&<div className={css.totalCard}><b>{ui("Total")}</b><b className={css.total}>{pkr(amount/100)}</b></div>}
    <button className={css.action} disabled={busy} onClick={()=>void pay()}><Banknote size={18}/>{busy?ui("Saving…"):pending?t("Check previous bill","Pichla bill check karein"):t("Cash received · save bill","Cash mil gaya · bill save karein")}</button></section>}
    </div></div></main>;
}
