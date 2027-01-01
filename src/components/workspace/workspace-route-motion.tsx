"use client";
import { useLayoutEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { animateOrigin, reducedMotion, visibleOrigin } from "./origin-motion";
import type { ModalMotionOrigin } from "./modal-portal";

type Trip = { home: string; page: string; linkIndex: number };
type Flight = { trip: Trip; back: boolean; origin: ModalMotionOrigin; clicked: number };
const pageKey = () => location.pathname + location.search;
const cards = () => Array.from(document.querySelectorAll<HTMLAnchorElement>("#workspace-main .sq-home a[href]"));
const address = (a: HTMLAnchorElement) => a.pathname + a.search;
function target() {
  const main = document.getElementById("workspace-main");
  if (!main || main.querySelector(".sq-home[role=status]")) return null;
  // A route may contain an arbitrarily long catalog. Morph the first meaningful surface,
  // not thousands of product rows or the persistent navigation/viewport.
  const heading = main.querySelector<HTMLElement>("h1");
  if (!heading || !heading.offsetWidth) return null;
  return heading.closest<HTMLElement>("header, .roster-title, .module-hero") ?? heading;
}

// Observe native Next links and history; do not hijack, delay, or replay navigation.
// Geometry lives only in this mounted shell, never in storage or the URLs.
export function WorkspaceRouteMotion() {
  const path = usePathname(), query = useSearchParams().toString();
  const committed = useRef("");
  const last = useRef<Trip | null>(null);
  const flight = useRef<Flight | null>(null);

  useLayoutEffect(() => {
    const drill = (trip: Trip, back: boolean, source: HTMLElement | null) => {
      const origin = visibleOrigin(source);
      flight.current = !origin || reducedMotion() ? null : { trip, back, origin, clicked: performance.now() };
    };
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button!==0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !(e.target instanceof Element)) return;
      const a = e.target.closest<HTMLAnchorElement>("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download") || a.origin !== location.origin) return;
      const from = pageKey(), to = address(a), history = last.current;
      if (from===to) return;
      const index = cards().indexOf(a);
      if (index !== -1 && /^\/(admin|staff)\//.test(to)) {
        const trip = { home: from, page: to, linkIndex: index };
        last.current = trip; drill(trip, false, a);
      } else if (history && history.page===from && history.home===to) {
        drill(history, true, target());
      } else {
        // A visit to a restaurant tab (then Back twice) must not erase the
        // link from which the user originally entered this workspace.
        if (from===history?.home) last.current=null;
        flight.current=null;
      }
    };
    const pop = () => {
      const trip = last.current, to = pageKey(), from = committed.current;
      if (trip && from===trip.page && to===trip.home) drill(trip, true, target());
      else if (trip && from===trip.home && to===trip.page) {
        const card = cards()[trip.linkIndex];
        drill(trip, false, card && address(card)===to ? card : null);
      } else { flight.current = null; }
    };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", pop, true);
    return () => { document.removeEventListener("click", click, true); window.removeEventListener("popstate", pop, true); };
  }, []);

  useLayoutEffect(() => {
    committed.current = pageKey();
    const pending = flight.current;
    if (!pending) return;
    const expected = pending.back ? pending.trip.home : pending.trip.page;
    if (pageKey()!==expected) return;
    let observer: MutationObserver | undefined, timer=0;
    const stop = () => { observer?.disconnect(); clearTimeout(timer); };
    const apply = () => {
      if (flight.current!==pending || pageKey()!==expected || performance.now()-pending.clicked>2500) { stop(); return true; }
      let element = pending.back || !document.querySelector("#workspace-main .sq-home") ? target() : null;
      if (pending.back) {
        const card = cards()[pending.trip.linkIndex];
        element = card && address(card)===pending.trip.page ? card : null;
      }
      if (!element || !visibleOrigin(element)) return false;
      flight.current = null;
      if (pending.back && (document.activeElement===document.body || document.activeElement===document.getElementById("workspace-main"))) element.focus({preventScroll:true});
      animateOrigin(element, pending.origin, false, undefined, pending.back);
      stop(); return true;
    };
    if (!apply()) {
      // App Router can commit a skeleton first. Never animate a stale response/route.
      const main=document.getElementById("workspace-main");
      if (main) { observer = new MutationObserver(apply); observer.observe(main,{childList:true,subtree:true}); timer=window.setTimeout(stop,2500); }
    }
    return stop;
  }, [path,query]);
  return null;
}
