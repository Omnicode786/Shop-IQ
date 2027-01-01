"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { ModalPortal } from "./modal-portal";
import { animateOrigin, cancelOriginMotion, visibleOrigin } from "./origin-motion";
import { useDisplayLanguage } from "./display-language";
import "./origin-editor.css";

/** The actual form survives the return animation. Native dialog supplies modal
 * focus containment / an inert backdrop; shared origin geometry supplies motion. */
export function OriginEditor(props: {
  source: HTMLElement; title: string; children:ReactNode; onDismiss:()=>void;
  busy?:boolean; saved?:boolean; error?:string; className?:string;
}) {
  return <ModalPortal><Editor {...props}/></ModalPortal>;
}
function Editor({source,title,children,onDismiss,busy=false,saved=false,error,className=""}:Parameters<typeof OriginEditor>[0]) {
  const {t}=useDisplayLanguage(),label=useId();
  const dialog=useRef<HTMLDialogElement>(null),surface=useRef<HTMLDivElement>(null);
  const closeButton=useRef<HTMLButtonElement>(null),finishing=useRef(false);
  const [closing,setClosing]=useState(false);
  const dismissRef=useRef(onDismiss); dismissRef.current=onDismiss;
  useLayoutEffect(()=>{
    const d=dialog.current!,card=surface.current!;
    d.showModal();
    (card.querySelector<HTMLElement>("input:not([type=checkbox]):not([type=radio]), textarea, select") ?? closeButton.current)?.focus({preventScroll:true});
    animateOrigin(card,visibleOrigin(source),false);
    return ()=>{cancelOriginMotion(card);if(d.open)d.close();};
  },[source]);
  const finish=useCallback((completed=false)=>{
    if(finishing.current||(!completed&&busy)||!surface.current)return;
    finishing.current=true;
    setClosing(true);
    animateOrigin(surface.current,visibleOrigin(source),true,()=>{
      dialog.current?.close();
      dismissRef.current();
      if(source.isConnected)source.focus({preventScroll:true});
    });
  },[source,busy]);
  useEffect(()=>{if(saved)finish(true);},[saved,finish]);
  return <dialog ref={dialog} className="sq-origin-editor" aria-labelledby={label}
    onCancel={e=>{e.preventDefault();finish();}} onClick={e=>{if(e.target===e.currentTarget)finish();}}>
    <div ref={surface} className={"sq-editor-card surface-card "+className}>
      <div className="sq-editor-head"><h2 id={label}>{title}</h2><button className="sq-editor-close" type="button" ref={closeButton} disabled={busy||closing} aria-label={t("Close editor","Close karein")} onClick={()=>finish()}><X size={20} aria-hidden="true"/></button></div>
      <div className="sq-editor-scroll">
        {error&&<p role="alert" className="sq-error-message sq-editor-error">{error}</p>}
        <fieldset disabled={busy||saved||closing}>{children}</fieldset>
        <button className="sq-editor-cancel" type="button" disabled={busy||saved||closing} onClick={()=>finish()}>{t("Cancel","Cancel")}</button>
      </div>
    </div>
  </dialog>;
}
