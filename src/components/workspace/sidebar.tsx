"use client";
import { closeDetails } from "./origin-motion";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, Ellipsis } from "lucide-react";
import type { Destination } from "@/lib/workspace-display";
import { useDisplayLanguage } from "./display-language";
import { Logo } from "@/components/logo";
import { WorkspaceIcon } from "./workspace-icons";

export function WorkspaceNav({ items, root }: { items: Destination[]; root: string; name: string }) {
  const {t:ui} = useDisplayLanguage();
  const { t } = useDisplayLanguage();
  const path = usePathname(),params = useSearchParams();
  const view = params.get("view") || (path.endsWith("/restaurant") ? "orders" : path.endsWith("/warehouse") ? "receive" : "");
  const desktop=useRef<HTMLDetailsElement>(null),mobile=useRef<HTMLDetailsElement>(null);
  const previous=useRef(path+"?"+view);
  const active=items.find(item => (root+item.module).split("?")[0]===path && (!item.module.includes("?") || item.module.endsWith("="+view)));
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
  function row(item:Destination,compact=false,dismiss=false){
    const selected=item===active;
    return <Link key={item.module} aria-current={selected?"page":undefined} href={root+item.module} className={"sq-nav-row"+(selected?" selected":"")+(compact?" sq-tab":"")} onClick={()=>{if(dismiss&&mobile.current)closeDetails(mobile.current);}}>
      <WorkspaceIcon size={20} name={item.icon}/><span>{t(item.label,item.urdu)}</span>
    </Link>;
  }
  return <>
    <aside className="sq-rail nav-surface">
      <div className="sq-brand-slot"><Logo href={root+"dashboard"} compact /></div>
      <nav aria-label={ui("Workspace")}><div className="sq-nav-group">{primary.map(item=>row(item))}</div>
        <details ref={desktop}><summary className="sq-more">{t("All tools","Saare tools")}<ChevronDown size={15}/></summary>
          <div className="sq-nav-group sq-more-list">{other.map(item=>row(item))}</div></details>
      </nav>
    </aside>
    <nav className="sq-tabs" aria-label={ui("Quick navigation")}>{primary.slice(0,3).map(item=>row(item,true))}
      <details ref={mobile} className="sq-mobile-more"><summary role="button" className="sq-nav-row sq-tab" data-current-tool={mobileOtherCurrent ? "true" : undefined} aria-current={mobileOtherCurrent ? "true" : undefined}><Ellipsis size={20}/><span>{t("More","Aur")}</span></summary>
        <section className="sq-mobile-panel" role="region" aria-label={ui("All workspace tools")}><h2>{t("All tools","Saare tools")}</h2>{items.map(item=>row(item,false,true))}</section>
      </details>
    </nav>
  </>;
}

