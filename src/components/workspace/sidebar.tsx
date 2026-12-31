"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, Ellipsis, Layers3, X } from "lucide-react";
import type { Destination } from "@/lib/workspace-display";
import { useDisplayLanguage } from "./display-language";
import { WorkspaceIcon } from "./workspace-icons";

export function WorkspaceNav({ items, root, name }: { items: Destination[]; root: string; name: string }) {
  const { t } = useDisplayLanguage();
  const path = usePathname();
  const params = useSearchParams();
  const view = params.get("view") || (path.endsWith("/restaurant") ? "orders" : path.endsWith("/warehouse") ? "receive" : "");
  const dialog = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [extended,setExtended] = useState(false);
  const busyPage = items.find(item => (root + item.module).split("?")[0] === path && (!item.module.includes("?") || item.module.endsWith("="+view)));
  const primary = items.slice(0,4);
  const other = items.slice(4);
  const inOther = other.some(item => item === busyPage);
  useEffect(() => { if (inOther) setExtended(true); }, [inOther]);
  useEffect(() => { if (dialog.current?.open) dialog.current.close(); }, [path,view]);
  function row(item: Destination, compact = false, dismiss = false) {
    const label = t(item.label,item.urdu);
    const active = item === busyPage;
    return <Link key={item.module} aria-current={active ? "page" : undefined} href={root + item.module} className={"sq-nav-row"+(active ? " selected" : "")+(compact ? " sq-tab" : "")} onClick={()=>{ if (dismiss) dialog.current?.close(); }}>
      <WorkspaceIcon size={20} name={item.icon}/><span>{label}</span>
    </Link>;
  }
  return <>
    <aside className="sq-rail">
      <Link href={root+"dashboard"} className="sq-brand" aria-label="ShopIQ home"><span><Layers3 size={22}/></span>Shop<b>IQ</b></Link>
      <nav aria-label="Workspace">
        <div className="sq-nav-group">{primary.map(item=>row(item))}</div>
        <button type="button" className="sq-more" aria-controls="desktop-more-tools" aria-expanded={extended} onClick={()=>setExtended(!extended)}>{t("All tools","Saare tools")}<ChevronDown size={15}/></button>
        {(extended) && <div className="sq-nav-group sq-more-list" id="desktop-more-tools">{other.map(item=>row(item))}</div>}
      </nav>
    </aside>
    <nav className="sq-tabs" aria-label="Quick navigation">{primary.slice(0,3).map(item=>row(item,true))}
      <button ref={menuButton} type="button" className="sq-nav-row sq-tab" onClick={()=>dialog.current?.showModal()}><Ellipsis size={20}/><span>{t("More","Aur")}</span></button>
    </nav>
    <dialog className="sq-dialog" ref={dialog} aria-labelledby="nav-dialog-title" onClose={()=>menuButton.current?.focus()} onClick={e=>{if(e.target===dialog.current) dialog.current.close();}}>
      <div className="sq-dialog-inner"><div className="sq-dialog-head"><h2 id="nav-dialog-title">{t("All tools","Saare tools")}</h2><button autoFocus aria-label="Close menu" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
        <nav aria-label="All workspace tools">{items.map(item=>row(item,false,true))}</nav>
      </div>
    </dialog>
  </>;
}

