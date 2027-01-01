"use client";

import { useEffect, type RefObject } from "react";

// Keep the existing portal and origin motion. Scope focus handling to the single
// visible form rather than stacking dialogs for its optional details.
const controls = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex='-1'])";
const available = (node: HTMLElement) => {
  let closed = node.closest("details:not([open])");
  while (closed) {
    if (!closed.querySelector(":scope > summary")?.contains(node)) return false;
    closed = closed.parentElement?.closest("details:not([open])") || null;
  }
  return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== "hidden" &&
    !node.closest("[inert]") && node.tabIndex >= 0;
};

export function useFormDialogFocus(active: boolean, panel: RefObject<HTMLElement | null>, trigger: RefObject<Element | null>) {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let cancelled = false;
    const origin = trigger.current;
    const focusInitial = () => {
      if (cancelled) return;
      const el = panel.current;
      if (!el) { frame = requestAnimationFrame(focusInitial); return; }
      const target = Array.from(el.querySelectorAll<HTMLElement>("[data-form-focus], input:not([disabled]), select:not([disabled])")).find(available)
        || Array.from(el.querySelectorAll<HTMLElement>(controls)).find(available);
      target?.focus({preventScroll:true});
    };
    frame = requestAnimationFrame(focusInitial);
    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !panel.current) return;
      const list = Array.from(panel.current.querySelectorAll<HTMLElement>(controls)).filter(available);
      if (!list.length) { event.preventDefault(); return; }
      const first = list[0], last = list[list.length - 1], focused = document.activeElement;
      if (!panel.current.contains(focused) || (!event.shiftKey && focused === last) || (event.shiftKey && focused === first)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({preventScroll:true});
      }
    };
    document.addEventListener("keydown", handleTab);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown",handleTab);
      if (origin instanceof HTMLElement && origin.isConnected && available(origin)) origin.focus({preventScroll:true});
    };
  }, [active,panel,trigger]);
}
