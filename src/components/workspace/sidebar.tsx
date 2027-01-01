"use client";
import { closeDetails } from "./origin-motion";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, Ellipsis } from "lucide-react";
import { activeDestination, type Destination } from "@/lib/workspace-display";
import { useDisplayLanguage } from "./display-language";
import { Logo } from "@/components/logo";
import { WorkspaceIcon } from "./workspace-icons";

export function WorkspaceNav({ items, root }: { items: Destination[]; root: string; name: string }) {
  const { t } = useDisplayLanguage();
  const path = usePathname(),params = useSearchParams();
  const view = params.get("view") || (path.endsWith("/restaurant") ? "orders" : path.endsWith("/warehouse") ? "receive" : "");
  const desktop=useRef<HTMLDetailsElement>(null),mobile=useRef<HTMLDetailsElement>(null);
  const previous=useRef(path+"?"+view);
  const active=activeDestination(items,root,path,view);
  const primary=items.slice(0,4),other=items.slice(4),inOther=other.some(item=>item===active);
  const mobileOtherCurrent = Boolean(active && !primary.slice(0,3).includes(active));
  useEffect(()=>{
    if(inOther&&desktop.current)desktop.current.open=true;
    const next=path+"?"+view;
    if(previous.current!==next && mobile.current)closeDetails(mobile.current);
    previous.current=next;
  },[path,view,inOther]);
  useEffect(()=>{
    const outside=(e:PointerEvent)=>{if(mobile.current?.open && !mobile.current.contains(e.target as Node))closeDetails(mobile.current);};
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"&&mobile.current?.open){e.preventDefault();closeDetails(mobile.current,true);}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[]);
  function groups(list:Destination[]){
    const people = (item:Destination) => ["staff","shifts","settings","setup"].includes(item.module);
    const manage = (item:Destination) => ["overview","reports","assistant","growth","restock"].includes(item.module);
    return [
      {label:t("Sales and stock","Sales aur stock"),items:list.filter(item=>!people(item)&&!manage(item))},
      {label:t("Manage business","Business sambhalein"),items:list.filter(manage)},
      {label:t("People & settings","Team aur settings"),items:list.filter(people)}
    ].filter(group=>group.items.length>0);
  }
  function row(item:Destination,compact=false,dismiss=false){
    const selected=item===active, title=t(item.label,item.urdu);
    const short:Record<string,[string,string]>={restaurant:["Order","Order"],kitchen:["Kitchen","Kitchen"],sale:["Bill","Bill"],receive:["Receive","Receive"],dispatch:["Dispatch","Dispatch"],transfer:["Move","Move"]};
    const label=compact&&short[item.icon] ? t(...short[item.icon]) : title;
    return <Link key={item.module} aria-current={selected?"page":undefined} aria-label={compact?title:undefined} href={root+item.module} className={"sq-nav-row"+(selected?" selected":"")+(compact?" sq-tab":"")} onClick={()=>{if(dismiss&&mobile.current)closeDetails(mobile.current);}}>
      <span className="sq-nav-icon"><WorkspaceIcon size={19} name={item.icon}/></span><span className="sq-nav-label">{label}</span>{selected&&!compact&&<span className="sq-nav-indicator" aria-hidden="true"/>}
    </Link>;
  }
  function groupRows(list:Destination[],dismiss=false) {
    return groups(list).map(group=><div className="sq-tool-group" key={group.label}><p>{group.label}</p><div className="sq-nav-group">{group.items.map(item=>row(item,false,dismiss))}</div></div>);
  }
  // A first-time owner has one task: set the permanent business type.
  if(path===root+"setup" && items.some(item=>item.module==="setup"))return null;
  return <>
    <aside className="sq-rail nav-surface">
      <div className="sq-brand-slot"><Logo href={root+"dashboard"} compact /></div>
      {active&&<div className="sq-rail-context">
        <span className="sq-rail-context-label">{t("Now viewing","Abhi dekh rahe hain")}</span>
        <div><span className="sq-nav-icon"><WorkspaceIcon size={20} name={active.icon}/></span><strong>{t(active.label,active.urdu)}</strong></div>
      </div>}
      <nav aria-label={t("Workspace")}><p className="sq-rail-caption">{t("Main tools","Zaroori tools")}</p><div className="sq-nav-group">{primary.map(item=>row(item))}</div>
        <details ref={desktop}><summary className="sq-more">{t("All tools","Saare tools")}<ChevronDown size={15}/></summary>
          <div className="sq-more-list">{groupRows(other)}</div></details>
      </nav>
    </aside>
    <nav className="sq-tabs" aria-label={t("Quick navigation")}>{primary.slice(0,3).map(item=>row(item,true))}
      <details ref={mobile} className="sq-mobile-more"><summary role="button" className="sq-nav-row sq-tab" data-current-tool={mobileOtherCurrent ? "true" : undefined} aria-current={mobileOtherCurrent ? "true" : undefined}><span className="sq-nav-icon"><Ellipsis size={20} aria-hidden="true"/></span><span className="sq-nav-label">{t("More","Aur")}</span></summary>
        <section className="sq-mobile-panel" role="region" aria-label={t("All workspace tools")}><h2>{t("More tools","Aur tools")}</h2>{groupRows(items.filter(item=>!primary.slice(0,3).includes(item)),true)}</section>
      </details>
    </nav>
  </>;
}

