// The same geometry and source-pill keyframes used by the original billing and product dialogs.
// Applied to actual live content only; no cloning, snapshots of customer data or navigation blocking.
import { captureModalOrigin, modalMotionStyle, type ModalMotionOrigin } from "./modal-portal";

export function visibleOrigin(el: HTMLElement | null) {
  if (!el?.isConnected) return null;
  const rect = el.getBoundingClientRect();
  if (rect.right <= 0 || rect.bottom <= 0 || rect.top >= innerHeight || rect.left >= innerWidth) return null;
  return captureModalOrigin(el);
}

export function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const active = new WeakMap<HTMLElement, () => void>();

export function cancelOriginMotion(el: HTMLElement) { active.get(el)?.(); }

export function animateOrigin(el: HTMLElement, origin: ModalMotionOrigin | null, closing: boolean, done?: () => void, returning = false) {
  cancelOriginMotion(el);
  if (!origin || reducedMotion() || !el.isConnected || !el.getAnimations) { done?.(); return; }
  const box = el.getBoundingClientRect();
  if (!box.width || !box.height) { done?.(); return; }
  const vars = modalMotionStyle(origin, box);
  for (const [key, value] of Object.entries(vars)) el.style.setProperty(key, String(value));
  const phase = closing || returning ? "out" : "in";
  el.dataset.originMotion = returning ? "return" : phase;
  const animation = el.getAnimations().find(a => "animationName" in a && a.animationName === "modal-origin-"+phase);
  let stopped = false;
  const clear = () => {
    if (stopped) return;
    stopped = true;
    active.delete(el);
    delete el.dataset.originMotion;
    for (const key of Object.keys(vars)) el.style.removeProperty(key);
  };
  const finish = () => { if (!stopped) { clear(); done?.(); } };
  active.set(el, clear);
  if (!animation) { finish(); return; }
  // Cancellation from e.g. an OS reduced-motion change must not strand a closing panel.
  void animation.finished.then(finish, finish);
}

type Disclosure = { source: HTMLElement; phase: "opening" | "open" | "closing" };
const disclosures = new WeakMap<HTMLDetailsElement, Disclosure>();
const summary = (d: HTMLDetailsElement) => d.querySelector<HTMLElement>(":scope > summary");
const surface = (d: HTMLDetailsElement) => d.querySelector<HTMLElement>(":scope > .sq-mobile-panel") || d;

export function openFrom(d: HTMLDetailsElement, source: HTMLElement) {
  const target = surface(d);
  // A nested disclosure's geometry should not be measured through an ancestor's transform.
  for (let a = d.parentElement?.closest<HTMLElement>("[data-origin-motion]"); a; a = a.parentElement?.closest("[data-origin-motion]") ?? null) cancelOriginMotion(a);
  cancelOriginMotion(target);
  const origin = visibleOrigin(source);
  d.open = true;
  if (!d.contains(source)) d.scrollIntoView({ block:"nearest", inline:"nearest", behavior:"instant" });
  disclosures.set(d, { source, phase: "opening" });
  animateOrigin(target, origin, false, () => { disclosures.set(d, { source, phase: "open" }); });
}

// Keep the element mounted until the return finishes; re-measure the *current* opener.
// Navigation can close without restoring focus; Escape and explicit dismissal restore it.
export function closeDetails(d: HTMLDetailsElement, returnFocus = false) {
  if (!d.open) return;
  const prev = disclosures.get(d);
  if (prev?.phase === "closing") return;
  const source = prev?.source?.isConnected ? prev.source : summary(d);
  if (!source) { d.open = false; return; }
  const target = surface(d);
  cancelOriginMotion(target);
  let origin = visibleOrigin(source);
  if (!d.contains(source)) {
    // Editing a dish expands a form ABOVE its opener: the live row will move
    // when we remove the form. Measure the post-collapse endpoint in one frame.
    const y=window.scrollY, x=window.scrollX;
    d.open=false;
    origin=visibleOrigin(source);
    d.open=true;
    if (window.scrollY!==y || window.scrollX!==x) window.scrollTo({left:x,top:y,behavior:"instant"});
  }
  disclosures.set(d, { source, phase: "closing" });
  animateOrigin(target, origin, true, () => {
    d.open = false;
    disclosures.delete(d);
    if (returnFocus && source.isConnected) {
      if (!visibleOrigin(source)) source.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
      source.focus({ preventScroll: true });
    }
  });
}

export function toggleDetails(d: HTMLDetailsElement, trigger: HTMLElement) {
  if (d.open && disclosures.get(d)?.phase !== "closing") closeDetails(d, true);
  else openFrom(d, trigger);
}
