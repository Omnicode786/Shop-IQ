"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { animateOrigin, cancelOriginMotion, closeDetails, toggleDetails, visibleOrigin } from "./origin-motion";
import { WorkspaceRouteMotion } from "./workspace-route-motion";
import "./origin-motion.css";

// Unmodified semantic details/summary still works before hydration or with JS disabled.
// A small delegated listener also covers new disclosures fetched after initial navigation.
export function WorkspaceMotion() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button || e.defaultPrevented || !(e.target instanceof Element)) return;
      const s = e.target.closest<HTMLElement>(".sq-shell details > summary");
      if (!s || !(s.parentElement instanceof HTMLDetailsElement) || e.target.closest("a, input, select, textarea, button")) return;
      e.preventDefault();
      toggleDetails(s.parentElement, s);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !(e.target instanceof Element)) return;
      const d = e.target.closest<HTMLDetailsElement>(".sq-shell details[open]");
      if (d) { e.preventDefault(); closeDetails(d, true); }
    };
    document.addEventListener("click", click);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("click", click); document.removeEventListener("keydown", escape); };
  }, []);
  return <WorkspaceRouteMotion/>;
}

export function OriginPanel({ open, source, onClose, children, id }: {
  open: boolean; source: RefObject<HTMLElement>; onClose: () => void; children: ReactNode; id: string;
}) {
  const [retained, setRetained] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = panel.current;
    if (!node) return;
    if (open) {
      setRetained(true);
      animateOrigin(node, visibleOrigin(source.current), false);
    } else {
      // Disable the retained form before paint, so closing cannot submit a second time.
      const restore = node.contains(document.activeElement);
      node.inert = true;
      if (restore) source.current?.focus({ preventScroll:true });
      animateOrigin(node, visibleOrigin(source.current), true, () => setRetained(false));
    }
    return () => { cancelOriginMotion(node); node.inert = false; };
  }, [open, source]);
  if (!open && !retained) return null;
  return <div id={id} ref={panel} onKeyDown={e => {
    if (e.key === "Escape" && !e.defaultPrevented && !(e.target as HTMLElement).closest("details[open]")) {
      e.preventDefault(); onClose();
    }
  }}>{children}</div>;
}
