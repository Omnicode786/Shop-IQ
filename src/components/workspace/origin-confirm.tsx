"use client";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { ModalPortal } from "./modal-portal";
import { animateOrigin, cancelOriginMotion, visibleOrigin } from "./origin-motion";
import { useDisplayLanguage } from "./display-language";

type Question = { source: HTMLElement; title: string; explanation: string; accept: string; run: () => void };
export function useOriginConfirm() {
  const [question, setQuestion] = useState<Question | null>(null);
  const ask = (source: HTMLElement, title: string, explanation: string, accept: string, run: () => void) =>
    setQuestion({ source, title, explanation, accept, run });
  const dismiss = useCallback(() => setQuestion(null), []);
  return { ask, confirmation: question && <ModalPortal><Confirm question={question} dismiss={dismiss}/></ModalPortal> };
}

function Confirm({ question, dismiss }: { question: Question; dismiss: () => void }) {
  const { t } = useDisplayLanguage();
  const label = useId(), description = useId();
  const modal = useRef<HTMLDialogElement>(null), card = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const finishing = useRef(false);
  useLayoutEffect(() => {
    const d = modal.current!, surface = card.current!;
    d.showModal();
    cancel.current?.focus({ preventScroll: true });
    animateOrigin(surface, visibleOrigin(question.source), false);
    return () => { cancelOriginMotion(surface); if (d.open) d.close(); };
  }, [question]);
  function finish(accept: boolean) {
    if (finishing.current || !card.current) return;
    finishing.current = true;
    // Retain the actual contents; don't send or modify order data on Escape, backdrop or Cancel.
    animateOrigin(card.current, visibleOrigin(question.source), true, () => {
      modal.current?.close();
      dismiss();
      if (question.source.isConnected) question.source.focus({ preventScroll:true });
      if (accept) question.run();
    });
  }
  return <dialog ref={modal} className="sq-native-confirm" aria-labelledby={label} aria-describedby={description}
    onCancel={e=>{e.preventDefault(); finish(false);}}
    onClick={e=>{if(e.target===e.currentTarget)finish(false);}}>
    <div ref={card} className="sq-confirm-card">
      <h2 id={label}>{question.title}</h2><p id={description}>{question.explanation}</p>
      <footer><button type="button" ref={cancel} onClick={()=>finish(false)}>{t("Go back","Wapas")}</button>
        <button type="button" onClick={()=>finish(true)}>{question.accept}</button></footer>
    </div>
  </dialog>;
}
